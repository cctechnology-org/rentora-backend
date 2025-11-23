import RentalPost from "../../models/rentalPostModel.js";
import Order from "../../models/RentalBookings.js";
import User from "../../models/UserModel.js";
import Payment from "../../models/Payment.js";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { generateAccessUrls } from "../../utils/s3Utils.js";
import { generateBookingConfirmationPDF } from "../../utils/pdfGenerator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

// Helper function to generate order ID
const generateOrderId = () => {
  const randomPart1 = Math.floor(1000 + Math.random() * 9000); // 4-digit random number
  const randomPart2 = Math.floor(100000 + Math.random() * 900000); // 6-digit random number
  return `${randomPart1}-${randomPart2}`;
};


//display posts
export const getAllRentalPosts = async (req, res) => {
  try {
    const rentalPosts = await RentalPost.find().populate(
      "clientId",
      "name accountId email"
    );

    // Generate signed URLs for each image
    const postsWithUrls = await Promise.all(
      rentalPosts.map(async (post) => {
        if (post.images && post.images.length > 0) {
          try {
            const signedUrls = await generateAccessUrls(post.images);
            return { ...post.toObject(), images: signedUrls };
          } catch (error) {
            console.error("Error generating URLs for post", post._id, error);
            return { ...post.toObject(), images: [] };
          }
        }
        return post;
      })
    );

    res.status(200).json(postsWithUrls);
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Failed to retrieve rental posts",
        error: error.message,
      });
  }
};

// Update getPostById
export const getPostById = async (req, res) => {
  try {
    const post = await RentalPost.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    // Generate signed URLs for images
    if (post.images && post.images.length > 0) {
      try {
        const signedUrls = await generateAccessUrls(post.images);
        post.images = signedUrls;
      } catch (error) {
        console.error("Error generating URLs for post", post._id, error);
        post.images = [];
      }
    }

    res.status(200).json(post);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching post", error: error.message });
  }
};

// Setup Nodemailer
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USERNAME,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Create a new order
export const createOrder = async (req, res) => {
  const { postId, paymentMethod, paymentType, transactionId, orderId } = req.body;

  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) return res.status(401).json({ message: "Unauthorized" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.id;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const post = await RentalPost.findById(postId).populate("clientId");
    if (!post)
      return res.status(404).json({ message: "Rental post not found" });

    // Check if the rental post is already booked
    if (post.status === "Booked") {
      return res
        .status(400)
        .json({
          message: "Cannot create order. The rental post is already booked.",
        });
    }

    // Use provided orderId or generate a new one
    const finalOrderId = orderId || generateOrderId();
    
    // Check if order with this ID already exists
    const existingOrder = await Order.findOne({ orderId: finalOrderId });
    if (existingOrder) {
      console.log('⚠️ Duplicate order creation attempt blocked:', finalOrderId);
      return res.status(200).json({ 
        message: "Order already exists",
        order: existingOrder,
        orderId: finalOrderId 
      });
    }

    // Additional check: Prevent duplicate orders for same user and post
    const recentOrder = await Order.findOne({
      userId: user._id,
      postId: postId,
      orderStatus: 'Order Confirmed',
      createdAt: { $gte: new Date(Date.now() - 60000) } // Within last 60 seconds
    });
    
    if (recentOrder) {
      console.log('⚠️ Duplicate order detected for user:', user.accountId, 'post:', postId);
      return res.status(200).json({ 
        message: "Order already created",
        order: recentOrder,
        orderId: recentOrder.orderId 
      });
    }

    // Calculate payment amounts
    const totalAmount = post.price;
    const fixedTokenAmount = 500; // Fixed token amount Rs. 500
    let paidAmount = totalAmount;
    let remainingAmount = 0;
    let paymentStatus = 'Paid';

    if (paymentType === 'partial') {
      paidAmount = fixedTokenAmount;
      remainingAmount = totalAmount - paidAmount;
      paymentStatus = 'Partially Paid';
    }

    // For cash on delivery, payment is not yet made
    if (paymentMethod === 'cash') {
      paymentStatus = paymentType === 'partial' ? 'Partially Paid' : 'Not Paid';
    }

    // Calculate check-in and check-out dates (default: 1 month from now)
    const checkInDate = new Date();
    const checkOutDate = new Date();
    checkOutDate.setMonth(checkOutDate.getMonth() + 1);

    const newOrder = new Order({
      orderId: finalOrderId,
      userId: user._id,
      accountId: user.accountId,
      postId,
      propertyId: postId, // Same as postId for compatibility
      userName: user.name,
      paymentMethod,
      paymentType: paymentType || 'full',
      totalAmount,
      paidAmount,
      remainingAmount,
      tokenPercentage: paymentType === 'partial' ? Math.round((fixedTokenAmount / totalAmount) * 100) : 100,
      transactionId,
      paymentStatus,
      checkInDate,
      checkOutDate,
      duration: 1, // Default 1 month
      price: totalAmount,
    });

    await newOrder.save();

    // Mark the post as Booked when order is confirmed
    post.status = "Booked";
    await post.save();

    // Construct full address from the post's address
    const fullAddress = `${post.address.province}, ${post.address.district}, ${
      post.address.municipality
    }${post.address.landmark ? ", " + post.address.landmark : ""}`;

    // Format payment method name
    const paymentMethodName = {
      'cash': 'Cash on Delivery',
      'khalti': 'Khalti',
      'nepalpay': 'Nepal Pay QR'
    }[newOrder.paymentMethod] || newOrder.paymentMethod;

    // HTML email template for the post owner
    const ownerMailOptions = {
      from: `"Rentoora" <${process.env.EMAIL_USERNAME}>`,
      to: post.clientId.email,
      subject: "🎉 Your Property Has Been Booked! - Rentoora",
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f3f4f6; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          
          <!-- Header with gradient -->
          <tr>
            <td style="background: linear-gradient(135deg, #7C3AED 0%, #5B21B6 100%); padding: 40px 30px; text-align: center;">
              <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" alt="Rentoora" style="width: 120px; height: auto; margin-bottom: 20px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 700;">Property Booked!</h1>
              <p style="color: #E9D5FF; margin: 10px 0 0 0; font-size: 16px;">Great news! You have a new booking</p>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="color: #1F2937; font-size: 16px; line-height: 1.6; margin: 0 0 20px 0;">
                Dear <strong>${post.clientId.name}</strong>,
              </p>
              <p style="color: #4B5563; font-size: 15px; line-height: 1.6; margin: 0 0 30px 0;">
                Congratulations! Your <strong style="color: #7C3AED;">${post.postType}</strong> has been successfully booked by <strong>${user.name}</strong>.
              </p>

              <!-- Booking ID Badge -->
              <div style="background-color: #F3F4F6; border-radius: 12px; padding: 20px; margin-bottom: 30px; text-align: center;">
                <p style="color: #6B7280; font-size: 13px; margin: 0 0 8px 0; text-transform: uppercase; letter-spacing: 1px;">Booking ID</p>
                <p style="color: #7C3AED; font-size: 24px; font-weight: 700; margin: 0; font-family: 'Courier New', monospace;">${newOrder.orderId}</p>
              </div>

              <!-- Booking Details -->
              <h2 style="color: #1F2937; font-size: 18px; font-weight: 600; margin: 0 0 20px 0; border-bottom: 2px solid #E5E7EB; padding-bottom: 10px;">
                📋 Booking Details
              </h2>
              
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 30px;">
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Booked By</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${user.name}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Account ID</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${user.accountId}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Property Type</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${post.postType}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Location</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${fullAddress}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Payment Method</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${paymentMethodName}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Payment Type</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${newOrder.paymentType === 'full' ? 'Full Payment' : 'Token Payment'}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Paid Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #10B981; font-size: 14px; font-weight: 700;">Rs. ${newOrder.paidAmount.toLocaleString()}</span>
                  </td>
                </tr>
                ${newOrder.remainingAmount > 0 ? `
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Remaining Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #EF4444; font-size: 14px; font-weight: 700;">Rs. ${newOrder.remainingAmount.toLocaleString()}</span>
                  </td>
                </tr>
                ` : ''}
                <tr>
                  <td style="padding: 12px 0;">
                    <span style="color: #6B7280; font-size: 14px;">Total Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0;">
                    <span style="color: #7C3AED; font-size: 18px; font-weight: 700;">Rs. ${newOrder.totalAmount.toLocaleString()}</span>
                  </td>
                </tr>
              </table>

              <!-- Status Badge -->
              <div style="background-color: #ECFDF5; border: 2px solid #10B981; border-radius: 8px; padding: 16px; margin-bottom: 30px; text-align: center;">
                <p style="color: #065F46; font-size: 14px; font-weight: 600; margin: 0;">
                  ✅ Property Status: <span style="color: #10B981;">BOOKED</span>
                </p>
              </div>

              <!-- PDF Attachment Notice -->
              <div style="background-color: #FEF3C7; border-left: 4px solid #F59E0B; padding: 16px; margin-bottom: 30px; border-radius: 4px;">
                <p style="color: #92400E; font-size: 14px; margin: 0; line-height: 1.6;">
                  📎 <strong>Booking confirmation PDF is attached</strong> to this email for your records.
                </p>
              </div>

              <p style="color: #4B5563; font-size: 15px; line-height: 1.6; margin: 0 0 10px 0;">
                If you have any questions or concerns, please don't hesitate to contact us.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #F9FAFB; padding: 30px; text-align: center; border-top: 1px solid #E5E7EB;">
              <p style="color: #6B7280; font-size: 14px; margin: 0 0 10px 0;">Best regards,</p>
              <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" alt="Rentoora" style="width: 100px; height: auto; margin-bottom: 10px;">
              <p style="color: #9CA3AF; font-size: 12px; margin: 0;">
                © 2025 Rentoora. All rights reserved.<br>
                Your Trusted Rental Platform
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
    };

    // HTML email template for the user
    const userMailOptions = {
      from: `"Rentoora" <${process.env.EMAIL_USERNAME}>`,
      to: user.email,
      subject: "✅ Booking Confirmed! Your Rental is Secured - Rentoora",
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f3f4f6; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          
          <!-- Header with gradient -->
          <tr>
            <td style="background: linear-gradient(135deg, #10B981 0%, #059669 100%); padding: 40px 30px; text-align: center;">
              <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" alt="Rentoora" style="width: 120px; height: auto; margin-bottom: 20px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 700;">Booking Confirmed!</h1>
              <p style="color: #D1FAE5; margin: 10px 0 0 0; font-size: 16px;">Your rental has been successfully secured</p>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding: 40px 30px;">
              <p style="color: #1F2937; font-size: 16px; line-height: 1.6; margin: 0 0 20px 0;">
                Dear <strong>${user.name}</strong>,
              </p>
              <p style="color: #4B5563; font-size: 15px; line-height: 1.6; margin: 0 0 30px 0;">
                Thank you for choosing Rentoora! Your booking for <strong style="color: #10B981;">${post.postType}</strong> at <strong>${fullAddress}</strong> has been successfully confirmed.
              </p>

              <!-- Booking ID Badge -->
              <div style="background-color: #F3F4F6; border-radius: 12px; padding: 20px; margin-bottom: 30px; text-align: center;">
                <p style="color: #6B7280; font-size: 13px; margin: 0 0 8px 0; text-transform: uppercase; letter-spacing: 1px;">Your Booking ID</p>
                <p style="color: #10B981; font-size: 24px; font-weight: 700; margin: 0; font-family: 'Courier New', monospace;">${newOrder.orderId}</p>
              </div>

              <!-- Booking Details -->
              <h2 style="color: #1F2937; font-size: 18px; font-weight: 600; margin: 0 0 20px 0; border-bottom: 2px solid #E5E7EB; padding-bottom: 10px;">
                📋 Booking Summary
              </h2>
              
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 30px;">
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Property Type</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${post.postType}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Property Name</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${post.propertyName || 'N/A'}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Location</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${fullAddress}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Check-in Date</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${new Date(newOrder.checkInDate).toLocaleDateString()}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Check-out Date</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${new Date(newOrder.checkOutDate).toLocaleDateString()}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Payment Method</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${paymentMethodName}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Payment Type</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #1F2937; font-size: 14px; font-weight: 600;">${newOrder.paymentType === 'full' ? 'Full Payment' : 'Token Payment'}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Paid Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #10B981; font-size: 14px; font-weight: 700;">Rs. ${newOrder.paidAmount.toLocaleString()}</span>
                  </td>
                </tr>
                ${newOrder.remainingAmount > 0 ? `
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #6B7280; font-size: 14px;">Remaining Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0; border-bottom: 1px solid #F3F4F6;">
                    <span style="color: #EF4444; font-size: 14px; font-weight: 700;">Rs. ${newOrder.remainingAmount.toLocaleString()}</span>
                  </td>
                </tr>
                ` : ''}
                <tr>
                  <td style="padding: 12px 0;">
                    <span style="color: #6B7280; font-size: 14px;">Total Amount</span>
                  </td>
                  <td align="right" style="padding: 12px 0;">
                    <span style="color: #10B981; font-size: 18px; font-weight: 700;">Rs. ${newOrder.totalAmount.toLocaleString()}</span>
                  </td>
                </tr>
              </table>

              ${newOrder.remainingAmount > 0 ? `
              <!-- Payment Reminder -->
              <div style="background-color: #FEF2F2; border: 2px solid #EF4444; border-radius: 8px; padding: 16px; margin-bottom: 30px;">
                <p style="color: #991B1B; font-size: 14px; font-weight: 600; margin: 0 0 8px 0;">
                  ⚠️ Payment Reminder
                </p>
                <p style="color: #7F1D1D; font-size: 13px; margin: 0; line-height: 1.6;">
                  You have paid <strong>Rs. ${newOrder.paidAmount.toLocaleString()}</strong> as token amount. Please pay the remaining amount of <strong>Rs. ${newOrder.remainingAmount.toLocaleString()}</strong> before check-in.
                </p>
              </div>
              ` : ''}

              <!-- PDF Attachment Notice -->
              <div style="background-color: #DBEAFE; border-left: 4px solid #3B82F6; padding: 16px; margin-bottom: 30px; border-radius: 4px;">
                <p style="color: #1E40AF; font-size: 14px; margin: 0; line-height: 1.6;">
                  📎 <strong>Booking confirmation PDF is attached</strong> to this email. Please keep it for your records.
                </p>
              </div>

              <!-- Contact Info -->
              <div style="background-color: #F9FAFB; border-radius: 8px; padding: 20px; margin-bottom: 20px;">
                <h3 style="color: #1F2937; font-size: 16px; font-weight: 600; margin: 0 0 12px 0;">Need Help?</h3>
                <p style="color: #6B7280; font-size: 14px; margin: 0; line-height: 1.6;">
                  If you have any questions or need assistance, please contact us at:<br>
                  📧 Email: support@rentoora.com<br>
                  📞 Phone: +977-9800000000
                </p>
              </div>

              <p style="color: #4B5563; font-size: 15px; line-height: 1.6; margin: 0;">
                Thank you for choosing Rentoora. We hope you enjoy your stay!
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #F9FAFB; padding: 30px; text-align: center; border-top: 1px solid #E5E7EB;">
              <p style="color: #6B7280; font-size: 14px; margin: 0 0 10px 0;">Best regards,</p>
              <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" alt="Rentoora" style="width: 100px; height: auto; margin-bottom: 10px;">
              <p style="color: #9CA3AF; font-size: 12px; margin: 0;">
                © 2025 Rentoora. All rights reserved.<br>
                Your Trusted Rental Platform
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
    };

    // Generate PDF for email attachment
    try {
      // Prepare data for PDF
      const bookingData = {
        orderId: newOrder.orderId,
        checkInDate: newOrder.checkInDate,
        checkOutDate: newOrder.checkOutDate,
        duration: newOrder.duration,
        totalAmount: newOrder.totalAmount,
        paymentType: newOrder.paymentType,
        paymentStatus: newOrder.paymentStatus,
        price: newOrder.price,
      };

      const paymentData = {
        paymentMethod: newOrder.paymentMethod,
        transactionId: newOrder.transactionId || 'Pending',
        amount: newOrder.paidAmount,
        paymentStatus: newOrder.paymentStatus,
        createdAt: newOrder.createdAt,
      };

      const userData = {
        name: user.name,
        email: user.email,
        phone: user.phoneNo || 'N/A',
        accountId: user.accountId,
        _id: user._id,
      };

      const propertyData = {
        name: post.propertyName,
        type: post.postType,
        address: fullAddress,
        price: post.price,
        owner: {
          name: post.clientId.name,
          email: post.clientId.email,
          phone: post.clientId.phoneNo || 'N/A',
          accountId: post.clientId.accountId,
          _id: post.clientId._id,
        },
      };

      // Generate PDF buffer
      const pdfBuffer = await generateBookingConfirmationPDF(
        bookingData,
        paymentData,
        userData,
        propertyData
      );

      // Update email options with PDF attachment
      ownerMailOptions.attachments = [{
        filename: `booking-confirmation-${newOrder.orderId}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf'
      }];

      userMailOptions.attachments = [{
        filename: `booking-confirmation-${newOrder.orderId}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf'
      }];

      console.log('📧 Sending emails with PDF attachment...');
    } catch (pdfError) {
      console.error('⚠️ PDF generation failed for email, sending without attachment:', pdfError.message);
    }

    // Send emails
    await transporter.sendMail(ownerMailOptions);
    await transporter.sendMail(userMailOptions);
    console.log('✅ Emails sent successfully');

    res
      .status(201)
      .json({ message: "Order placed successfully", order: newOrder });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

//order canclation
export const cancelOrder = async (req, res) => {
  const { orderId } = req.params;
  const { canceledById } = req.body; // Extract canceledById from the request body

  try {
    // Security: Verify the user from JWT token matches the canceledById
    const tokenUserId = req.userId; // This comes from authenticateToken middleware
    if (tokenUserId !== canceledById) {
      return res.status(403).json({ 
        message: "Forbidden: You can only cancel orders with your own user ID." 
      });
    }

    // Find the order by ID and populate the related post and its clientId (owner of the post)
    const order = await Order.findById(orderId).populate({
      path: "postId",
      populate: { path: "clientId" }, // Populate the clientId to get the owner's details
    });

    if (!order) return res.status(404).json({ message: "Order not found." });

    // Security: Verify the user canceling is the one who created the order
    if (order.userId.toString() !== canceledById) {
      return res.status(403).json({ 
        message: "Forbidden: You can only cancel your own orders." 
      });
    }

    // Security: Check if order is already canceled
    if (order.orderStatus === "Order Canceled") {
      return res.status(400).json({ 
        message: "Order is already canceled." 
      });
    }

    // Fetch the user who is canceling the order (the user making the cancellation)
    const cancelingUser = await User.findById(canceledById);
    if (!cancelingUser)
      return res.status(404).json({ message: "Canceling user not found." });

    // Update order status and cancellation details
    order.orderStatus = "Order Canceled";
    order.canceledBy = cancelingUser.name;
    order.canceledById = canceledById;
    order.canceledAccountId = cancelingUser.accountId;

    await order.save();

    // Update post status if the order is linked to a post
    if (order.postId) {
      order.postId.status = "Not Booked"; // Assuming you have a status field to indicate booking status
      await order.postId.save();
    }

    // Get the owner's email (owner of the post) from the populated clientId
    const ownerEmail = order.postId.clientId.email;
    const ownerName = order.postId.clientId.name;

    // Get the email and name of the user who created the order
    const orderCreator = await User.findById(order.userId);
    if (!orderCreator)
      return res.status(404).json({ message: "Order creator not found." });
    const orderCreatorEmail = orderCreator.email;

    // HTML email template for the post owner (who created the post)
    const ownerMailOptions = {
      from: process.env.EMAIL_USERNAME,
      to: ownerEmail,
      subject: "Order Cancellation Notification - Rentoora",
      html: `
   <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; background-color: #f0f4f8; padding: 30px;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 30px; border-radius: 12px; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.1);">
      <h2 style="color: #1a5f7a; font-size: 28px; margin-bottom: 20px;">Dear ${ownerName},</h2>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 20px;">We regret to inform you that your rental post <strong style="color: #e74c3c; font-weight: 600;">"${
        order.postId.postType
      }"</strong> has been canceled. Please find the details below:</p>
      <div style="padding: 20px; background-color: #e8f4fd; border-left: 5px solid #3498db; margin-bottom: 20px; border-radius: 5px;">
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Order ID:</strong> ${
          order.orderId
        }</p>
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Canceled By:</strong> ${
          cancelingUser.name
        }</p>
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Canceled On:</strong> ${new Date(
          order.updatedAt
        ).toLocaleString()}</p>
      </div>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 20px;">If you have any questions or concerns regarding this cancellation, please don't hesitate to reach out to our support team.</p>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 10px;">Best regards,</p>
      <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" style="width:180px; height:60px; margin-bottom: 10px;" alt="Rentoora Logo">
      <p style="font-size: 18px; font-weight: 600; color: #3498db; margin: 0;">The Rentoora Team</p>
    </div>
  </div>


            `,
    };

    // HTML email template for the user who made the order
    const userMailOptions = {
      from: process.env.EMAIL_USERNAME,
      to: orderCreatorEmail, // Email of the user who made the order
      subject: "Your Order Has Been Canceled - Rentoora",
      html: `
   <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; background-color: #f0f4f8; padding: 30px;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 30px; border-radius: 12px; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.1);">
      <h2 style="color: #1a5f7a; font-size: 28px; margin-bottom: 20px;">Dear ${
        orderCreator.name
      },</h2>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 20px;">We regret to inform you that your order for the rental post <strong style="color: #e74c3c; font-weight: 600;">"${
        order.postId.postType
      }"</strong> has been canceled. Please find the details below:</p>
      <div style="padding: 20px; background-color: #e8f4fd; border-left: 5px solid #3498db; margin-bottom: 20px; border-radius: 5px;">
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Order ID:</strong> ${
          order.orderId
        }</p>
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Rental Post:</strong> ${
          order.postId.postType
        }</p>
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Canceled By:</strong> ${
          cancelingUser.name
        }</p>
        <p style="font-size: 15px; color: #2c3e50; margin: 10px 0;"><strong style="color: #3498db;">Canceled On:</strong> ${new Date(
          order.updatedAt
        ).toLocaleString()}</p>
      </div>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 20px;">If you have any questions or need further assistance regarding this cancellation, please don't hesitate to contact our support team.</p>
      <p style="font-size: 16px; line-height: 1.6; margin-bottom: 10px;">Best regards,</p>
      <img src="https://rentoora.bhishansah.com.np/assets/Main_logo-CEv0uvA6.png" style="width:180px; height:60px; margin-bottom: 10px;" alt="Rentoora Logo">
      <p style="font-size: 18px; font-weight: 600; color: #3498db; margin: 0;">The Rentoora Team</p>
    </div>
  </div>
            `,
    };

    // Send emails to both the post owner and the user who made the order
    await transporter.sendMail(ownerMailOptions);
    await transporter.sendMail(userMailOptions);

    res
      .status(200)
      .json({ message: "Order canceled successfully and notifications sent." });
  } catch (error) {
    console.error("Error while canceling order:", error); // Log the error for debugging
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Update rental post status
export const updatePostStatus = async (req, res) => {
  const { postId } = req.params;
  const { status } = req.body;

  try {
    const post = await RentalPost.findByIdAndUpdate(
      postId,
      { status },
      { new: true }
    );
    if (!post) return res.status(404).json({ message: "Post not found" });

    res.status(200).json(post);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};
