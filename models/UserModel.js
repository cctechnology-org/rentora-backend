import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  accountId: { type: String, required: true, unique: true },
  role: { type: Number, enum: [0, 1], default: 0 }, // 0 for client, 1 for admin
  profilePhotoKey: { type: String },  // Changed from profilePhotoPath
  citizenshipImageKey: { type: String },  // Changed from citizenshipImagePath
  profilePhotoUrl: { type: String },  // New field for direct URL access
  citizenshipImageUrl: { type: String }, 
  phoneNo: { type: String },
  dateOfBirth: { type: Date },
  selectedGender: { type: String },
  gender: { type: String },
  province: { type: String },
  district: { type: String },
  verified: { type: Boolean, default: false },
  municipality: { type: String },
  otp: { type: String }, 
  otpExpiry: { type: Date },
  // KYC Fields
  fatherName: { type: String },
  motherName: { type: String },
  occupation: { type: String },
  idNumber: { type: String },
  kycDocumentKey: { type: String },
  kycDocumentUrl: { type: String },
  kycStatus: { 
    type: String, 
    enum: ['pending', 'under_review', 'verified', 'rejected'], 
    default: 'pending' 
  },
  kycSubmittedAt: { type: Date },
  kycVerifiedAt: { type: Date } 
}, { timestamps: true }); 

userSchema.pre('save', function(next) {
  if (this.dateOfBirth) {
    this.dateOfBirth.setUTCHours(0, 0, 0, 0); 
  }
  next();
});

export default mongoose.model('User', userSchema);
