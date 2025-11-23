import nodemailer from 'nodemailer';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../../models/UserModel.js'; // Import your User model
import dotenv from 'dotenv';


dotenv.config(); // Load environment variables from .env file

// Email transporter configuration
const transporter = nodemailer.createTransport({
  service: 'Gmail',
  auth: {
    user: process.env.EMAIL_USERNAME,
    pass: process.env.EMAIL_PASSWORD,
  },
  tls: {
    rejectUnauthorized: false,
  },
});

// Send OTP function
export const sendOTP = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'User not found with the provided email' });
    }

    // Generate OTP (6-digit)
    const otp = crypto.randomInt(100000, 999999).toString(); // Ensure OTP is a string

    // Save OTP and its expiry to the user model
    user.otp = otp;
    user.otpExpiry = Date.now() + 5 * 60 * 1000; // OTP valid for 5 minutes
    await user.save();

    // Create transporter for sending email
    const transporter = nodemailer.createTransport({
      service: 'Gmail', // or any other email service
      auth: {
        user: process.env.EMAIL_USERNAME,
        pass: process.env.EMAIL_PASSWORD, // You should also set this in your .env file
      },
    });

    // Styled email content
    const mailOptions = {
      from: process.env.EMAIL_USERNAME,
      to: email,
      subject: 'Password Reset OTP',
      html: `
             <div style="font-family: 'Arial', sans-serif; max-width: 600px; margin: 0; border: 2px solid #4A90E2; border-radius: 15px; padding: 30px; background-color: #f9f9f9;">
        <div style="color: #4A90E2; font-size: 20px;  text-align: center; ">
            <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-DhX5r0Yp.png" style="width: 120px; " alt="" >
            
            <p>Reset Password OTP</p>
        </div>


        <div style="padding: 20px; background-color: #fff; border-left: 6px solid #4A90E2; margin-bottom: 25px; box-shadow: 0 4px 8px rgba(0,0,0,0.1);">
          <h3 style="font-weight: bold; font-size: 24px; color: #4A90E2; margin-bottom: 10px;">Your OTP: <span style="color: #D9534F;">${otp}</span></h3>
          <p style="font-size: 13px; color: #666;">This OTP is valid for <strong>5 minutes</strong>.</p>
        </div>
        <p style="font-size: 15px; line-height: 1.2; color: #333; margin-bottom: 25px;">
            We're glad to have you with us! To reset your password, please use  OTP.
          </p>
        <p style="font-size: 16px; color: #666; margin-bottom: 25px;">If you didn't request this, please ignore this email.</p>
        <footer style="margin-top: 30px; text-align: center;  font-size: 14px; color: #888; border-top: 1px solid #eaeaea; padding-top: 20px;">
          &copy; ${new Date().getFullYear()} Rentoora Pvt. Ltd. All rights reserved.
        </footer>
      </div>

      `,
    };

    // Send email
    transporter.sendMail(mailOptions, (error) => {
      if (error) {
        return res.status(500).json({ message: 'Error sending email', error });
      }
      res.status(200).json({ message: 'OTP sent to email', email });
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};


// Verify OTP function
export const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: 'OTP are required' });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Ensure the OTP is parsed as a string for comparison
    const otpParsed = String(otp);

    // Check if the OTP matches
    if (String(user.otp) !== otpParsed) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    // Check if the OTP has expired
    if (Date.now() > user.otpExpiry) {
      return res.status(400).json({ message: 'OTP has expired' });
    }

    // Clear OTP after successful verification
    user.otp = null; 
    user.otpExpiry = null; 
    await user.save();

    res.status(200).json({ message: 'OTP verified. You can now reset your password.' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Reset password function
// Reset password function
export const resetPassword = async (req, res) => {
  try {
    const { email, newPassword } = req.body;
    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Update the user's password
    user.password = hashedPassword;
    user.otp = null; // Clear OTP after reset
    user.otpExpiry = null; // Clear OTP expiry after reset
    await user.save();

    // Send a confirmation email after successful password reset
    const mailOptions = {
      from: process.env.EMAIL_USERNAME,
      to: email,
      subject: 'Password Reset Successful',
      html: `
        <div style=" font-family: 'Arial', sans-serif; max-width: 600px; margin: 0; border: 2px solid #4A90E2; border-radius: 15px; padding: 30px; background-color: #f9f9f9;">
        <div style="color: #4A90E2; font-size: 20px;  text-align: center; ">
            <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-DhX5r0Yp.png" style="width: 120px; " alt="" >
            
            <p style="font-size:14px;">Password Reset Successfully</p>
        </div>
        <p style="font-size: 12px; line-height: 1.6; text-align: left;color: #333; margin-bottom: 25px;">
          Hello <strong>${user.name}</strong>,<br>Your password has been successfully reset.
        </p>
        <div style="padding: 8px; background-color: #fff; border-left: 6px solid #4A90E2; margin-bottom: 25px; box-shadow: 0 4px 8px rgba(0,0,0,0.1);">
          <h3 style="font-weight: bold; font-size: 13px; color: #4A90E2; margin-bottom: 10px;">Password Reset Confirmation</h3>
          <p style="font-size: 16px; color: #666;">You can now log in with your new password.</p>
        </div>
        <p style="font-size: 16px; color: #666; margin-bottom: 25px;">If you didn't request this password reset, please contact us immediately.</p>
        <footer style="margin-top: 30px; text-align: center; font-size: 14px; color: #888; border-top: 1px solid #eaeaea; padding-top: 20px;">
          &copy; ${new Date().getFullYear()} Rentoora Pvt. Ltd. All rights reserved.
        </footer>
      </div>
      `,
    };

    // Send the email
    transporter.sendMail(mailOptions, (error) => {
      if (error) {
        console.error('Error sending email:', error);
      }
    });

    // Respond to the client
    res.status(200).json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Error in resetPassword:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
