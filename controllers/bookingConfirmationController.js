import { generateAndUploadBookingConfirmation, regeneratePDFUrl } from '../services/bookingConfirmationService.js';
import Order from '../models/RentalBookings.js';

/**
 * Generate Booking Confirmation PDF
 * POST /api/booking-confirmation/generate/:orderId
 */
export const generateBookingConfirmationPDF = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Order ID is required',
      });
    }

    const result = await generateAndUploadBookingConfirmation(orderId);

    res.status(200).json({
      success: true,
      message: 'Booking confirmation PDF generated successfully',
      data: result,
    });
  } catch (error) {
    console.error('Generate PDF Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate booking confirmation PDF',
      error: error.message,
    });
  }
};

/**
 * Get Booking Confirmation PDF URL
 * GET /api/booking-confirmation/:orderId
 */
export const getBookingConfirmationPDF = async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findOne({ orderId });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    if (!order.bookingConfirmationPDF || !order.bookingConfirmationPDF.url) {
      return res.status(404).json({
        success: false,
        message: 'Booking confirmation PDF not found. Please generate it first.',
      });
    }

    // Check if URL is expired (older than 6 days)
    const urlAge = Date.now() - new Date(order.bookingConfirmationPDF.urlGeneratedAt || order.bookingConfirmationPDF.generatedAt).getTime();
    const sixDays = 6 * 24 * 60 * 60 * 1000;

    if (urlAge > sixDays) {
      // Regenerate URL
      console.log('PDF URL expired, regenerating...');
      const newUrl = await regeneratePDFUrl(orderId);
      
      return res.status(200).json({
        success: true,
        message: 'Booking confirmation PDF URL regenerated',
        data: {
          orderId,
          pdfUrl: newUrl,
          fileName: order.bookingConfirmationPDF.fileName,
          generatedAt: order.bookingConfirmationPDF.generatedAt,
          regenerated: true,
        },
      });
    }

    res.status(200).json({
      success: true,
      message: 'Booking confirmation PDF retrieved successfully',
      data: {
        orderId,
        pdfUrl: order.bookingConfirmationPDF.url,
        fileName: order.bookingConfirmationPDF.fileName,
        generatedAt: order.bookingConfirmationPDF.generatedAt,
        regenerated: false,
      },
    });
  } catch (error) {
    console.error('Get PDF Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve booking confirmation PDF',
      error: error.message,
    });
  }
};

/**
 * Regenerate PDF URL
 * POST /api/booking-confirmation/regenerate-url/:orderId
 */
export const regenerateBookingConfirmationURL = async (req, res) => {
  try {
    const { orderId } = req.params;

    const newUrl = await regeneratePDFUrl(orderId);

    res.status(200).json({
      success: true,
      message: 'PDF URL regenerated successfully',
      data: {
        orderId,
        pdfUrl: newUrl,
      },
    });
  } catch (error) {
    console.error('Regenerate URL Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to regenerate PDF URL',
      error: error.message,
    });
  }
};

/**
 * Get All Orders with PDF Status
 * GET /api/booking-confirmation/orders
 */
export const getOrdersWithPDFStatus = async (req, res) => {
  try {
    const userId = req.user.id; // From auth middleware

    const orders = await Order.find({ userId })
      .select('orderId paymentStatus orderStatus bookingConfirmationPDF createdAt')
      .sort({ createdAt: -1 });

    const ordersWithStatus = orders.map(order => ({
      orderId: order.orderId,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      createdAt: order.createdAt,
      hasPDF: !!order.bookingConfirmationPDF?.url,
      pdfUrl: order.bookingConfirmationPDF?.url || null,
      pdfGeneratedAt: order.bookingConfirmationPDF?.generatedAt || null,
    }));

    res.status(200).json({
      success: true,
      count: ordersWithStatus.length,
      data: ordersWithStatus,
    });
  } catch (error) {
    console.error('Get Orders Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve orders',
      error: error.message,
    });
  }
};

export default {
  generateBookingConfirmationPDF,
  getBookingConfirmationPDF,
  regenerateBookingConfirmationURL,
  getOrdersWithPDFStatus,
};
