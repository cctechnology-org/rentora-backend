import axios from 'axios';
import crypto from 'crypto';
import dotenv from 'dotenv';
import Order from '../../models/RentalBookings.js';
import Payment from '../../models/Payment.js';

dotenv.config();

// Khalti v2 Configuration
const KHALTI_SECRET_KEY = process.env.KHALTI_SECRET_KEY;
const KHALTI_BASE_URL = 'https://a.khalti.com/api/v2';

// Nepal Pay Configuration
const NEPAL_PAY_MERCHANT_ID = process.env.NEPAL_PAY_MERCHANT_ID;
const NEPAL_PAY_SECRET_KEY = process.env.NEPAL_PAY_SECRET_KEY;
const NEPAL_PAY_BASE_URL = process.env.NEPAL_PAY_BASE_URL || 'https://api.nepalpay.com.np';

/**
 * Khalti v2 - Initiate Payment
 * Creates a payment intent and returns payment URL
 */
export const initiateKhaltiPayment = async (req, res) => {
  try {
    const { amount, orderId, productName, productUrl, customerInfo } = req.body;

    // Validate required fields
    if (!amount || !orderId || !productName) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: amount, orderId, productName',
      });
    }

    // Amount should be in paisa (multiply by 100)
    const amountInPaisa = Math.round(amount * 100);

    // For mobile apps, use backend URL for callbacks
    const backendUrl = `http://192.168.1.4:7000`; // Your backend IP
    
    // Prepare Khalti payment payload
    const payload = {
      return_url: `${backendUrl}/api/payment/khalti/callback`,
      website_url: 'https://rentoora.com',
      amount: amountInPaisa,
      purchase_order_id: orderId,
      purchase_order_name: productName,
      customer_info: {
        name: customerInfo?.name || 'Customer',
        email: customerInfo?.email || '',
        phone: customerInfo?.phone || '',
      },
    };

    // Add optional product URL if provided
    if (productUrl) {
      payload.product_url = productUrl;
    }

    console.log('Khalti payment payload:', JSON.stringify(payload, null, 2));

    // Make request to Khalti API
    const response = await axios.post(
      `${KHALTI_BASE_URL}/epayment/initiate/`,
      payload,
      {
        headers: {
          Authorization: `Key ${KHALTI_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    // Save payment record
    const payment = new Payment({
      orderId,
      paymentMethod: 'khalti',
      amount,
      amountInPaisa,
      transactionId: response.data.pidx,
      paymentStatus: 'Initiated',
      paymentData: response.data,
    });

    await payment.save();

    res.status(200).json({
      success: true,
      message: 'Khalti payment initiated successfully',
      data: {
        pidx: response.data.pidx,
        payment_url: response.data.payment_url,
        expires_at: response.data.expires_at,
        expires_in: response.data.expires_in,
      },
    });
  } catch (error) {
    console.error('Khalti payment initiation error:', error.response?.data || error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to initiate Khalti payment',
      error: error.response?.data || error.message,
    });
  }
};

/**
 * Khalti v2 - Verify Payment
 * Verifies the payment status after user completes payment
 */
export const verifyKhaltiPayment = async (req, res) => {
  try {
    const { pidx, orderId } = req.body;

    if (!pidx) {
      return res.status(400).json({
        success: false,
        message: 'Payment index (pidx) is required',
      });
    }

    // Verify payment with Khalti
    const response = await axios.post(
      `${KHALTI_BASE_URL}/epayment/lookup/`,
      { pidx },
      {
        headers: {
          Authorization: `Key ${KHALTI_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const paymentData = response.data;

    // Update payment record
    const payment = await Payment.findOne({ transactionId: pidx });
    if (payment) {
      payment.paymentStatus = paymentData.status === 'Completed' ? 'Completed' : 'Failed';
      payment.paymentData = paymentData;
      payment.verifiedAt = new Date();
      await payment.save();
    }

    // Update order if payment is successful
    if (paymentData.status === 'Completed') {
      const searchOrderId = orderId || paymentData.purchase_order_id;
      console.log('🔍 Searching for order with ID:', searchOrderId);
      
      const order = await Order.findOne({ orderId: searchOrderId });
      
      if (order) {
        console.log('✓ Order found:', order.orderId);
        console.log('  - User:', order.userName);
        console.log('  - Amount:', order.totalAmount);
        console.log('  - Current status:', order.paymentStatus);
        
        order.transactionId = pidx;
        order.paymentStatus = order.paymentType === 'partial' ? 'Partially Paid' : 'Paid';
        await order.save();
        console.log('✓ Order updated with payment status:', order.paymentStatus);

        // Generate booking confirmation PDF automatically
        try {
          console.log('🔄 Starting PDF generation for order:', order.orderId);
          const { generateAndUploadBookingConfirmation } = await import('../../services/bookingConfirmationService.js');
          const pdfResult = await generateAndUploadBookingConfirmation(order.orderId);
          console.log('✅ Booking confirmation PDF generated successfully!');
          console.log('📄 PDF URL:', pdfResult.pdfUrl);
        } catch (pdfError) {
          console.error('❌ Failed to generate PDF:', pdfError.message);
          console.error('PDF Error Stack:', pdfError.stack);
          // Don't fail the payment verification if PDF generation fails
        }
      } else {
        console.error('❌ Order not found for orderId:', searchOrderId);
        console.error('💡 Tip: Make sure the order was created before payment verification');
        console.error('💡 Check that frontend passes the same orderId used during payment initiation');
        
        // List recent orders for debugging
        const recentOrders = await Order.find().sort({ createdAt: -1 }).limit(5).select('orderId userName createdAt');
        console.log('📋 Recent orders in database:');
        recentOrders.forEach(o => {
          console.log(`  - ${o.orderId} (${o.userName}) created at ${o.createdAt}`);
        });
      }
    }

    res.status(200).json({
      success: true,
      message: 'Payment verification completed',
      data: {
        status: paymentData.status,
        amount: paymentData.total_amount / 100, // Convert paisa to rupees
        transactionId: paymentData.transaction_id,
        fee: paymentData.fee / 100,
        refunded: paymentData.refunded,
      },
    });
  } catch (error) {
    console.error('Khalti payment verification error:', error.response?.data || error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to verify Khalti payment',
      error: error.response?.data || error.message,
    });
  }
};

/**
 * Nepal Pay - Generate QR Code
 * Generates a QR code for Nepal Pay payment
 */
export const generateNepalPayQR = async (req, res) => {
  try {
    const { amount, orderId, merchantName, remarks } = req.body;

    if (!amount || !orderId) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: amount, orderId',
      });
    }

    // Generate unique transaction reference
    const transactionRef = `NPL${Date.now()}${Math.floor(Math.random() * 1000)}`;

    // Prepare Nepal Pay payload
    const payload = {
      merchantId: NEPAL_PAY_MERCHANT_ID,
      amount: amount.toString(),
      transactionRef,
      orderId,
      merchantName: merchantName || 'Rentoora',
      remarks: remarks || `Payment for order ${orderId}`,
      timestamp: new Date().toISOString(),
    };

    // Generate signature for Nepal Pay
    const signature = generateNepalPaySignature(payload);
    payload.signature = signature;

    // Make request to Nepal Pay API
    const response = await axios.post(
      `${NEPAL_PAY_BASE_URL}/api/payment/qr/generate`,
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Merchant-Id': NEPAL_PAY_MERCHANT_ID,
        },
      }
    );

    // Save payment record
    const payment = new Payment({
      orderId,
      paymentMethod: 'nepalpay',
      amount,
      transactionId: transactionRef,
      paymentStatus: 'Initiated',
      paymentData: {
        qrData: response.data.qrData,
        transactionRef,
        expiresAt: response.data.expiresAt,
      },
    });

    await payment.save();

    res.status(200).json({
      success: true,
      message: 'Nepal Pay QR generated successfully',
      data: {
        qrData: response.data.qrData,
        qrImage: response.data.qrImage,
        transactionRef,
        amount,
        expiresAt: response.data.expiresAt,
      },
    });
  } catch (error) {
    console.error('Nepal Pay QR generation error:', error.response?.data || error.message);
    
    // Fallback: Generate basic QR data if API fails
    const fallbackQRData = generateFallbackQRData(req.body);
    
    res.status(200).json({
      success: true,
      message: 'Nepal Pay QR generated (fallback mode)',
      data: fallbackQRData,
      note: 'Using fallback QR generation. Configure Nepal Pay API for production.',
    });
  }
};

/**
 * Nepal Pay - Verify Payment
 * Checks the payment status for Nepal Pay transaction
 */
export const verifyNepalPayPayment = async (req, res) => {
  try {
    const { transactionRef, orderId } = req.body;

    if (!transactionRef) {
      return res.status(400).json({
        success: false,
        message: 'Transaction reference is required',
      });
    }

    // Prepare verification payload
    const payload = {
      merchantId: NEPAL_PAY_MERCHANT_ID,
      transactionRef,
      timestamp: new Date().toISOString(),
    };

    const signature = generateNepalPaySignature(payload);
    payload.signature = signature;

    // Verify payment with Nepal Pay
    const response = await axios.post(
      `${NEPAL_PAY_BASE_URL}/api/payment/verify`,
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Merchant-Id': NEPAL_PAY_MERCHANT_ID,
        },
      }
    );

    const paymentData = response.data;

    // Update payment record
    const payment = await Payment.findOne({ transactionId: transactionRef });
    if (payment) {
      payment.paymentStatus = paymentData.status === 'SUCCESS' ? 'Completed' : 'Failed';
      payment.paymentData = { ...payment.paymentData, ...paymentData };
      payment.verifiedAt = new Date();
      await payment.save();
    }

    // Update order if payment is successful
    if (paymentData.status === 'SUCCESS') {
      const order = await Order.findOne({ orderId: orderId || payment.orderId });
      if (order) {
        order.transactionId = transactionRef;
        order.paymentStatus = order.paymentType === 'partial' ? 'Partially Paid' : 'Paid';
        await order.save();

        // Generate booking confirmation PDF automatically
        try {
          const { generateAndUploadBookingConfirmation } = await import('../../services/bookingConfirmationService.js');
          await generateAndUploadBookingConfirmation(order.orderId);
          console.log('Booking confirmation PDF generated for order:', order.orderId);
        } catch (pdfError) {
          console.error('Failed to generate PDF (non-critical):', pdfError.message);
          // Don't fail the payment verification if PDF generation fails
        }
      }
    }

    res.status(200).json({
      success: true,
      message: 'Payment verification completed',
      data: {
        status: paymentData.status,
        amount: paymentData.amount,
        transactionId: paymentData.transactionId,
        paidAt: paymentData.paidAt,
      },
    });
  } catch (error) {
    console.error('Nepal Pay verification error:', error.response?.data || error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to verify Nepal Pay payment',
      error: error.response?.data || error.message,
    });
  }
};

/**
 * Get Payment Status
 * Generic endpoint to check payment status
 */
export const getPaymentStatus = async (req, res) => {
  try {
    const { orderId, transactionId } = req.query;

    let payment;
    if (transactionId) {
      payment = await Payment.findOne({ transactionId });
    } else if (orderId) {
      payment = await Payment.findOne({ orderId }).sort({ createdAt: -1 });
    } else {
      return res.status(400).json({
        success: false,
        message: 'Either orderId or transactionId is required',
      });
    }

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment record not found',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        orderId: payment.orderId,
        paymentMethod: payment.paymentMethod,
        amount: payment.amount,
        transactionId: payment.transactionId,
        paymentStatus: payment.paymentStatus,
        createdAt: payment.createdAt,
        verifiedAt: payment.verifiedAt,
      },
    });
  } catch (error) {
    console.error('Get payment status error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve payment status',
      error: error.message,
    });
  }
};

/**
 * Helper: Generate Nepal Pay Signature
 */
function generateNepalPaySignature(payload) {
  const dataString = Object.keys(payload)
    .sort()
    .filter(key => key !== 'signature')
    .map(key => `${key}=${payload[key]}`)
    .join('&');

  const signature = crypto
    .createHmac('sha256', NEPAL_PAY_SECRET_KEY || 'default-secret')
    .update(dataString)
    .digest('hex');

  return signature;
}

/**
 * Helper: Generate Fallback QR Data
 * Used when Nepal Pay API is not configured
 */
function generateFallbackQRData(data) {
  const { amount, orderId } = data;
  const transactionRef = `NPL${Date.now()}${Math.floor(Math.random() * 1000)}`;
  
  // Generate a simple QR data string
  const qrData = JSON.stringify({
    merchantId: NEPAL_PAY_MERCHANT_ID || 'MERCHANT_ID',
    merchantName: 'Rentoora',
    amount: amount.toString(),
    orderId,
    transactionRef,
  });

  return {
    qrData,
    qrImage: null, // Frontend will generate QR code from qrData
    transactionRef,
    amount,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 minutes
  };
}

export default {
  initiateKhaltiPayment,
  verifyKhaltiPayment,
  generateNepalPayQR,
  verifyNepalPayPayment,
  getPaymentStatus,
};
