import express from 'express';
import { register, login, getUserData, logout, updateUserDetails, updateProfilePic,changePassword,getUploadUrls, checkProviderRegistration ,getFileAccessUrl, refreshToken, updateKYC } from '../controllers/AuthController/userController.js';
import { sendOTP, verifyOTP, resetPassword } from '../controllers/AuthController/resetPassword.js';
import  {authenticateToken}  from '../middleware/auth.js';
import {deleteFile} from '../controllers/AuthController/deleteimageController.js';


const userRoute = express.Router();
// login basic route
userRoute.post('/register', register);
userRoute.post('/login', login);
userRoute.post('/logout', authenticateToken, logout);
userRoute.post('/change-password', authenticateToken, changePassword);
//file access /modification route to handle S3 Bucket
userRoute.post('/get-upload-urls', getUploadUrls);
userRoute.get('/file-access/:key', getFileAccessUrl);
userRoute.delete('/delete-file', deleteFile);
userRoute.post('/update-profile-pic', authenticateToken, updateProfilePic);

userRoute.put('/update-user-details', authenticateToken, updateUserDetails);
userRoute.get('/check-provider', authenticateToken, checkProviderRegistration);
userRoute.get('/user-data',authenticateToken, getUserData);
userRoute.post('/refresh-token', authenticateToken, refreshToken);

userRoute.post('/send-otp', sendOTP);
userRoute.post('/verify-otp', verifyOTP);
userRoute.post('/reset-password', resetPassword);

// KYC route
userRoute.post('/update-kyc', authenticateToken, updateKYC);

export default userRoute;








