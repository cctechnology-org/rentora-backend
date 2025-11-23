import express from 'express';
import {
  initiateKhaltiPayment,
  verifyKhaltiPayment,
  generateNepalPayQR,
  verifyNepalPayPayment,
  getPaymentStatus,
} from '../controllers/paymentController/paymentController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Khalti Payment Routes
router.post('/khalti/initiate', authenticateToken, initiateKhaltiPayment);
router.post('/khalti/verify', authenticateToken, verifyKhaltiPayment);

// Nepal Pay Routes
router.post('/nepalpay/generate-qr', authenticateToken, generateNepalPayQR);
router.post('/nepalpay/verify', authenticateToken, verifyNepalPayPayment);

// Generic Payment Status
router.get('/status', authenticateToken, getPaymentStatus);

export default router;
