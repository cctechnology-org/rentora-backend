import { generateBookingConfirmationPDF } from '../utils/pdfGenerator.js';
import { uploadPDFToS3 } from '../utils/pdfS3Upload.js';
import Order from '../models/RentalBookings.js';
import Payment from '../models/Payment.js';

/**
 * Generate and Upload Booking Confirmation PDF
 * @param {string} orderId - Order ID
 * @returns {Promise<Object>} PDF details with S3 URL
 */
export const generateAndUploadBookingConfirmation = async (orderId) => {
  try {
    // Fetch order with populated fields
    const order = await Order.findOne({ orderId })
      .populate('userId', 'name email phoneNo accountId')
      .populate({
        path: 'propertyId',
        select: 'propertyName postType address price clientId',
        populate: {
          path: 'clientId',
          select: 'name email phoneNo accountId'
        }
      });

    if (!order) {
      throw new Error('Order not found');
    }

    // Fetch payment details
    const payment = await Payment.findOne({ orderId }).sort({ createdAt: -1 });

    if (!payment) {
      throw new Error('Payment record not found');
    }

    // Prepare data for PDF generation
    const bookingData = {
      orderId: order.orderId,
      checkInDate: order.checkInDate,
      checkOutDate: order.checkOutDate,
      duration: order.duration,
      totalAmount: order.totalAmount || order.price,
      paymentType: order.paymentType,
      paymentStatus: order.paymentStatus,
      price: order.price,
    };

    const paymentData = {
      paymentMethod: payment.paymentMethod,
      transactionId: payment.transactionId,
      amount: payment.amount,
      paymentStatus: payment.paymentStatus,
      createdAt: payment.createdAt,
    };

    const userData = {
      name: order.userId?.name || order.userName,
      email: order.userId?.email || 'N/A',
      phone: order.userId?.phoneNo || 'N/A',
      accountId: order.userId?.accountId || order.accountId,
      _id: order.userId?._id,
    };

    const propertyData = {
      name: order.propertyId?.propertyName || 'N/A',
      type: order.propertyId?.postType || 'Rental',
      address: order.propertyId?.address ? 
        `${order.propertyId.address.municipality}, ${order.propertyId.address.district}, ${order.propertyId.address.province}${order.propertyId.address.landmark ? ', ' + order.propertyId.address.landmark : ''}` : 'N/A',
      price: order.propertyId?.price || order.price,
      owner: {
        name: order.propertyId?.clientId?.name || 'Property Owner',
        email: order.propertyId?.clientId?.email || 'N/A',
        phone: order.propertyId?.clientId?.phoneNo || 'N/A',
        accountId: order.propertyId?.clientId?.accountId || 'N/A',
        _id: order.propertyId?.clientId?._id || null,
      },
    };

    // Generate PDF
    console.log('Generating PDF for order:', orderId);
    const pdfBuffer = await generateBookingConfirmationPDF(
      bookingData,
      paymentData,
      userData,
      propertyData
    );

    // Upload to S3
    console.log('Uploading PDF to S3...');
    const fileName = `booking-confirmation-${orderId}.pdf`;
    const s3Result = await uploadPDFToS3(pdfBuffer, fileName);

    // Update order with PDF details
    order.bookingConfirmationPDF = {
      s3Key: s3Result.key,
      url: s3Result.url,
      fileName: s3Result.fileName,
      generatedAt: new Date(),
    };
    await order.save();

    console.log('Booking confirmation PDF generated and uploaded successfully');

    return {
      success: true,
      orderId,
      pdfUrl: s3Result.url,
      s3Key: s3Result.key,
      fileName: s3Result.fileName,
    };
  } catch (error) {
    console.error('Error generating booking confirmation:', error);
    throw error;
  }
};

/**
 * Regenerate PDF URL if expired
 * @param {string} orderId - Order ID
 * @returns {Promise<string>} New signed URL
 */
export const regeneratePDFUrl = async (orderId) => {
  try {
    const order = await Order.findOne({ orderId });

    if (!order || !order.bookingConfirmationPDF?.s3Key) {
      throw new Error('Booking confirmation PDF not found');
    }

    const { getS3SignedUrl } = await import('../utils/pdfS3Upload.js');
    const newUrl = await getS3SignedUrl(order.bookingConfirmationPDF.s3Key);

    // Update URL in database
    order.bookingConfirmationPDF.url = newUrl;
    order.bookingConfirmationPDF.urlGeneratedAt = new Date();
    await order.save();

    return newUrl;
  } catch (error) {
    console.error('Error regenerating PDF URL:', error);
    throw error;
  }
};

export default {
  generateAndUploadBookingConfirmation,
  regeneratePDFUrl,
};
