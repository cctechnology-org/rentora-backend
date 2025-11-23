import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../../models/UserModel.js';
import ServiceProvider from '../../models/ServiceProviderModel.js';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { 
  generatePresignedUrl, 
  deleteFileFromS3, 
  generateAccessUrl, 
} from '../../utils/s3Utils.js';

dotenv.config();

// Function to generate a random password
const generateRandomPassword = () => {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let password = '';
  for (let i = 0; i < 8; i++) {
    password += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return password;
};

// Generate Account_ID
const generateAccountId = (firstName) => {
  const randomNum = Math.floor(100000 + Math.random() * 900000);
  return `${firstName}${randomNum}`;
};

// Nodemailer configuration for email sending
const transporter = nodemailer.createTransport({
  service: 'Gmail',
  auth: {
    user: process.env.EMAIL_USERNAME,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Get upload URLs for S3 direct upload
export const getUploadUrls = async (req, res) => {
  try {
    const { fileNames, fileTypes, fileFields } = req.body;
    
    if (!fileNames || !fileTypes || !fileFields || 
        fileNames.length !== fileTypes.length || 
        fileNames.length !== fileFields.length) {
      return res.status(400).json({ 
        message: 'Invalid file data',
        details: { fileNames, fileTypes, fileFields }
      });
    }

    const uploadData = await Promise.all(
      fileNames.map(async (fileName, index) => {
        try {
          const fileType = fileTypes[index];
          const fileField = fileFields[index];
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9).toString().padStart(16, '0');
          const fileExtension = fileName.split('.').pop();
          
          let key;
          if (fileField === 'profilePhoto') {
            key = `ClientDocuments/profilePhoto/profilepic_${uniqueSuffix}.${fileExtension}`;
          } else if (fileField === 'citizenshipImage') {
            key = `ClientDocuments/citizenshipImage/citizenship_${uniqueSuffix}.${fileExtension}`;
          } else {
            key = `ClientDocuments/other/upload_${uniqueSuffix}.${fileExtension}`;
          }

          const uploadUrl = await generatePresignedUrl(key, fileType);
          return { fileName, uploadUrl, key };
        } catch (error) {
          console.error(`Error generating URL for file ${fileName}:`, error);
          throw error;
        }
      })
    );

    res.status(200).json({ uploadData });
  } catch (error) {
    console.error('Error generating upload URLs:', error);
    res.status(500).json({ 
      message: 'Error generating upload URLs', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

export const getFileAccessUrl = async (req, res) => {
  try {
    const { key } = req.params;
    const accessUrl = await generateAccessUrl(key);
    res.json({ accessUrl });
  } catch (error) {
    res.status(500).json({ 
      message: 'Error generating access URL', 
      error: error.message 
    });
  }
};


export const register = async (req, res) => {
  try {
    const { 
      name, 
      email, 
      phoneNo, 
      dateOfBirth, 
      selectedGender, 
      province, 
      district, 
      municipality,
      profilePhotoKey,
      citizenshipImageKey
    } = req.body;

    // Validate required fields (profilePhotoKey and citizenshipImageKey are now optional)
    if (!name || !email || !phoneNo || !dateOfBirth || !selectedGender || 
        !province || !district || !municipality) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      // Clean up uploaded files
      if (profilePhotoKey) {
        await deleteFileFromS3(profilePhotoKey).catch(console.error);
      }
      if (citizenshipImageKey) {
        await deleteFileFromS3(citizenshipImageKey).catch(console.error);
      }
      return res.status(400).json({ message: 'User already exists' });
    }

    // Generate random password and account ID
    const randomPassword = generateRandomPassword();
    const hashedPassword = await bcrypt.hash(randomPassword, 12);
    const accountId = generateAccountId(name.split(' ')[0].charAt(0).toUpperCase());

    // Create new user with file keys (both profilePhotoKey and citizenshipImageKey are optional)
    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      accountId,
      role: 0,
      phoneNo,
      dateOfBirth,
      selectedGender,
      province,
      district,
      municipality,
      profilePhotoKey: profilePhotoKey || null,
      citizenshipImageKey: citizenshipImageKey || null
    });

    await newUser.save();

    // Send welcome email using async/await
    const mailOptions = {
      from: process.env.EMAIL_USERNAME,
      to: email,
      subject: 'Welcome to Rentoora - Your Account Details',
      html: `
      <div style="font-family: 'Arial', sans-serif;  padding: 20px;">
        <div style="max-width: 600px;  background-color: #fceded; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
          <div style="padding: 20px; text-align: center; background-color: #4f46e5; color: #fafafa;">
            <h1 style="font-size: 24px; font-weight: 600; margin: 0;">Welcome to Rentoora</h1>
          </div>
          <div style="padding: 20px;">
            <p style="font-size: 16px; color: #1f2937; margin-bottom: 16px;">Hello <strong>${name}</strong>,</p>
            <p style="font-size: 16px; color: #1f2937; margin-bottom: 16px;">
             Your account has been created successfully.
            </p>
            <div style="padding: 10px; background-color: #f4daed; border-left: 4px solid #4f46e5; margin-bottom: 16px;">
              <p style="font-size: 14px; color: #4b5563;"><strong>Account ID:</strong> ${accountId}</p>
              <p style="font-size: 14px; color: #4b5563;"><strong>Password:</strong> ${randomPassword}</p>
            </div>
            <p style="font-size: 14px; color: #1f2937; margin-bottom: 16px;">
              Please change your password after your first login.
            </p>
            <p style="font-size: 14px; color: #1f2937;">
              Thank you for joining us!
            </p>
            <p style="font-size: 14px; color: #1f2937; margin-top: 16px;">
              Best regards,<br>
              <strong>The Rentoora Team</strong>
            </p>
          </div>
        </div>
      </div>
      `,
    };

    // Send email and wait for confirmation
    await new Promise((resolve, reject) => {
      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.error('Error sending email:', error);
          reject(error);
        } else {
          console.log('Email sent:', info.response);
          resolve(info);
        }
      });
    });

    // Only send success response after email is sent
    res.status(201).json({ 
      message: 'User registered successfully', 
      accountId,
      userId: newUser._id
    });

  } catch (error) {
    console.error('Registration error:', error);
    
    // Clean up uploaded files if registration fails
    if (req.body.profilePhotoKey) {
      await deleteFileFromS3(req.body.profilePhotoKey).catch(console.error);
    }
    if (req.body.citizenshipImageKey) {
      await deleteFileFromS3(req.body.citizenshipImageKey).catch(console.error);
    }
    
    res.status(500).json({ 
      message: 'Registration failed. Please try again.', 
      error: error.message 
    });
  }
};

//controller function for Change password 
export const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify the old password
    const isPasswordCorrect = await bcrypt.compare(oldPassword, user.password);
    if (!isPasswordCorrect) {
      return res.status(400).json({ message: 'Old password is incorrect' });
    }

    // Hash the new password
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);

    // Update password in the database
    user.password = hashedNewPassword;
    await user.save();

    res.status(200).json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong', error: error.message });
  }
};

//function to controller Login  
export const login = async (req, res) => {
  try {
    const { emailOrAccountId, password } = req.body;

    // Find user by email or accountId
    const user = await User.findOne({
      $or: [{ email: emailOrAccountId }, { accountId: emailOrAccountId }]
    });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if the password is correct
    const isPasswordCorrect = await bcrypt.compare(password, user.password);
    if (!isPasswordCorrect) {
      return res.status(400).json({ message: 'Invalid password' });
    }
    // Generate JWT token with user email, id, and role (75 minutes = 1h 15m)
    const token = jwt.sign(
      { email: user.email, id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '75m' } // 1 hour 15 minutes
    );
    // Send the response
    res.status(200).json({
      result: {
        userId: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
      redirectUrl: user.role === 1 ? '/admin-dashboard' : user.role === 0 ? '/client-dashboard' : '/',
    });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong' });
  }
};


// Logout controller function
export const logout = async (req, res) => {
  try {
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error logging out' });
  }
};



// Update user details controller function
export const updateUserDetails = async (req, res) => {
  try {
    const { name, email, phoneNo, province, district, municipality } = req.body;
    const userId = req.userId;

    // Update user with the new details
    const updatedUser = await User.findByIdAndUpdate(userId, {
      name,
      email,
      phoneNo,
      province,
      district,
      municipality,
    }, { new: true }); // "new: true" returns the updated document

    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Return updated user details
    res.json({
      message: 'User details updated successfully',
      user: updatedUser
    });
  } catch (error) {
    res.status(500).json({ message: 'Error updating user details', error: error.message });
  }
};



export const checkProviderRegistration = async (req, res) => {
  try {
    const userId = req.user.id; 
    
    // Check if user exists
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Check if user has registered as any type of provider
    const provider = await ServiceProvider.findOne({ userId });
    if (!provider) {
      return res.status(200).json({ success: true, isProvider: false });
    }

    res.status(200).json({
      success: true,
      isProvider: true,
      providerStatus: provider.status,
      providerType: provider.serviceType,
      isVerified: provider.verified,
      availability: provider.availability
    });
  } catch (error) {
    console.error('Error checking provider registration:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error',
      error: error.message 
    });
  }
};



// Update the updateProfilePic function
export const updateProfilePic = async (req, res) => {
  try {
    const { key } = req.body; // Expecting the S3 key from client
    
    if (!key) {
      return res.status(400).json({ message: 'No file key provided' });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete old profile photo if it exists
    if (user.profilePhotoKey) {
      await deleteFileFromS3(user.profilePhotoKey).catch(console.error);
    }

    // Update user with new key and generate access URL
    user.profilePhotoKey = key;
    user.profilePhotoUrl = await generateAccessUrl(key);
    await user.save();

    res.status(200).json({ 
      message: 'Profile picture updated successfully',
      profilePhotoUrl: user.profilePhotoUrl
    });
  } catch (error) {
    console.error('Error updating profile picture:', error);
    res.status(500).json({ 
      message: 'Error updating profile picture', 
      error: error.message 
    });
  }
};

// Update the getUserData function
// ... (keep all other imports and functions the same)

// Update the getUserData function
export const getUserData = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Generate fresh URLs with current time
    let profilePhotoUrl = null;
    let citizenshipImageUrl = null;
    let kycDocumentUrl = null;
    
    try {
      if (user.profilePhotoKey) {
        profilePhotoUrl = await generateAccessUrl(user.profilePhotoKey, 86400);
      }
      
      if (user.citizenshipImageKey) {
        citizenshipImageUrl = await generateAccessUrl(user.citizenshipImageKey, 86400);
      }

      if (user.kycDocumentKey) {
        kycDocumentUrl = await generateAccessUrl(user.kycDocumentKey, 86400);
      }
    } catch (error) {
      console.error('Error generating image URLs:', error);
      // Continue without image URLs if there's an error
    }

    const userData = {
      name: user.name,
      email: user.email,
      selectedGender: user.selectedGender,
      role: user.role,
      accountId: user.accountId,
      profilePhotoUrl,
      citizenshipImageUrl,
      phoneNo: user.phoneNo,
      dateOfBirth: user.dateOfBirth,
      selectedGender: user.selectedGender,
      province: user.province,
      district: user.district,
      municipality: user.municipality,
      // KYC fields
      fatherName: user.fatherName,
      motherName: user.motherName,
      occupation: user.occupation,
      idNumber: user.idNumber,
      kycStatus: user.kycStatus,
      kycDocumentUrl,
      kycSubmittedAt: user.kycSubmittedAt,
      kycVerifiedAt: user.kycVerifiedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    res.json(userData);
  } catch (error) {
    console.error('Error fetching user data:', error);
    res.status(500).json({ 
      message: 'Error fetching user data', 
      error: error.message 
    });
  }
};

// Refresh Token endpoint
export const refreshToken = async (req, res) => {
  try {
    // req.userId comes from authenticateToken middleware
    const user = await User.findById(req.userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Generate new token with 75 minutes expiry
    const newToken = jwt.sign(
      { email: user.email, id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '75m' } // 1 hour 15 minutes
    );

    res.status(200).json({
      token: newToken,
      message: 'Token refreshed successfully'
    });
  } catch (error) {
    console.error('Error refreshing token:', error);
    res.status(500).json({ 
      message: 'Error refreshing token', 
      error: error.message 
    });
  }
};

// KYC Update Controller
export const updateKYC = async (req, res) => {
  try {
    const { fatherName, motherName, occupation, idNumber, kycDocumentKey } = req.body;
    const userId = req.userId;

    // Validate required fields
    if (!fatherName || !motherName || !occupation || !idNumber || !kycDocumentKey) {
      // Clean up uploaded document if validation fails
      if (kycDocumentKey) {
        await deleteFileFromS3(kycDocumentKey).catch(console.error);
      }
      return res.status(400).json({ 
        message: 'All KYC fields are required',
        missingFields: {
          fatherName: !fatherName,
          motherName: !motherName,
          occupation: !occupation,
          idNumber: !idNumber,
          kycDocumentKey: !kycDocumentKey
        }
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      // Clean up uploaded document if user not found
      if (kycDocumentKey) {
        await deleteFileFromS3(kycDocumentKey).catch(console.error);
      }
      return res.status(404).json({ message: 'User not found' });
    }

    // Delete old KYC document if it exists
    if (user.kycDocumentKey) {
      await deleteFileFromS3(user.kycDocumentKey).catch(console.error);
    }

    // Generate access URL for the document
    const kycDocumentUrl = await generateAccessUrl(kycDocumentKey, 86400);

    // Update user with KYC information
    user.fatherName = fatherName;
    user.motherName = motherName;
    user.occupation = occupation;
    user.idNumber = idNumber;
    user.kycDocumentKey = kycDocumentKey;
    user.kycDocumentUrl = kycDocumentUrl;
    user.kycStatus = 'under_review';
    user.kycSubmittedAt = new Date();

    await user.save();

    res.status(200).json({
      message: 'KYC information submitted successfully',
      kycStatus: user.kycStatus,
      kycData: {
        fatherName: user.fatherName,
        motherName: user.motherName,
        occupation: user.occupation,
        idNumber: user.idNumber,
        kycStatus: user.kycStatus,
        kycSubmittedAt: user.kycSubmittedAt
      }
    });
  } catch (error) {
    console.error('Error updating KYC:', error);
    
    // Clean up uploaded document if update fails
    if (req.body.kycDocumentKey) {
      await deleteFileFromS3(req.body.kycDocumentKey).catch(console.error);
    }
    
    res.status(500).json({ 
      message: 'Error updating KYC information', 
      error: error.message 
    });
  }
};











