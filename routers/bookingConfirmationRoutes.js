import express from 'express';
import {
  generateBookingConfirmationPDF,
  getBookingConfirmationPDF,
  regenerateBookingConfirmationURL,
  getOrdersWithPDFStatus,
} from '../controllers/bookingConfirmationController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Generate booking confirmation PDF
router.post('/generate/:orderId', authenticateToken, generateBookingConfirmationPDF);

// Get booking confirmation PDF URL
router.get('/:orderId', authenticateToken, getBookingConfirmationPDF);

// Regenerate PDF URL (if expired)
router.post('/regenerate-url/:orderId', authenticateToken, regenerateBookingConfirmationURL);

// Get all orders with PDF status
router.get('/orders/list', authenticateToken, getOrdersWithPDFStatus);

export default router;
