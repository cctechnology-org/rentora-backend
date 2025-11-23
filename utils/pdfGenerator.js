import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Generate Booking Confirmation PDF
 * @param {Object} bookingData - Booking details
 * @param {Object} paymentData - Payment details
 * @param {Object} userData - User details
 * @param {Object} propertyData - Property details
 * @returns {Promise<Buffer>} PDF buffer
 */
export const generateBookingConfirmationPDF = async (bookingData, paymentData, userData, propertyData) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ 
        size: 'A4', 
        margin: 0,
        info: {
          Title: `Booking Confirmation - ${bookingData.orderId}`,
          Author: 'Rentoora',
          Subject: 'Booking Confirmation Slip',
        }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Color Scheme
      const primaryColor = '#7C3AED'; // Purple
      const secondaryColor = '#10B981'; // Green
      const accentColor = '#F59E0B'; // Amber
      const darkColor = '#1F2937'; // Dark Gray
      const lightColor = '#F8FAFC'; // Light Gray
      const borderColor = '#E5E7EB'; // Border Gray
      const textDark = '#374151'; // Text Dark
      const textLight = '#6B7280'; // Text Light

      // Draw background and header
      drawBackground(doc, primaryColor);
      drawHeader(doc, primaryColor, lightColor);

      // Main content container
      const contentStartY = 140;
      doc.rect(30, contentStartY, doc.page.width - 60, doc.page.height - 200)
         .fillColor('#FFFFFF')
         .fill()
         .strokeColor(borderColor)
         .lineWidth(1)
         .stroke();

      let currentY = contentStartY + 30;

      // Title and Order Info
      doc.fontSize(24)
         .fillColor(primaryColor)
         .font('Helvetica-Bold')
         .text('BOOKING CONFIRMATION', 50, currentY, { align: 'center' });

      currentY += 40;

      // Order ID and Date
      doc.fontSize(10)
         .fillColor(textLight)
         .font('Helvetica')
         .text(`Order ID: ${bookingData.orderId}`, 50, currentY, { align: 'center' });

      currentY += 15;
      
      doc.fontSize(9)
         .fillColor(textLight)
         .text(`Generated on: ${new Date().toLocaleString('en-US', { 
           dateStyle: 'full', 
           timeStyle: 'short' 
         })}`, { align: 'center' });

      currentY += 30;

      // Status Badge
      const statusText = bookingData.paymentStatus === 'Paid' ? 'CONFIRMED' : 'PENDING';
      const statusColor = bookingData.paymentStatus === 'Paid' ? secondaryColor : accentColor;
      
      const statusWidth = doc.widthOfString(statusText) + 20;
      doc.rect(doc.page.width / 2 - statusWidth / 2, currentY, statusWidth, 25)
         .fillColor(statusColor)
         .fill();
      
      doc.fontSize(11)
         .fillColor('#FFFFFF')
         .font('Helvetica-Bold')
         .text(statusText, doc.page.width / 2 - statusWidth / 2, currentY + 7, {
           width: statusWidth,
           align: 'center'
         });

      currentY += 50;

      // Two Column Layout for Details
      const columnWidth = (doc.page.width - 120) / 2;
      const leftColumnX = 50;
      const rightColumnX = doc.page.width / 2 + 10;

      // Property Details
      drawDetailCard(doc, leftColumnX, currentY, columnWidth, 120, '🏠 PROPERTY DETAILS', primaryColor);
      drawPropertyDetails(doc, propertyData, bookingData, leftColumnX + 15, currentY + 40, textDark, textLight);

      // Customer Details
      drawDetailCard(doc, rightColumnX, currentY, columnWidth, 120, '👤 CUSTOMER DETAILS', primaryColor);
      drawCustomerDetails(doc, userData, rightColumnX + 15, currentY + 40, textDark, textLight);

      currentY += 140;

      // Owner Details
      drawDetailCard(doc, leftColumnX, currentY, columnWidth, 120, '👑 PROPERTY OWNER', primaryColor);
      drawOwnerDetails(doc, propertyData.owner, leftColumnX + 15, currentY + 40, textDark, textLight);

      // Payment Details
      drawDetailCard(doc, rightColumnX, currentY, columnWidth, 120, '💰 PAYMENT DETAILS', primaryColor);
      drawPaymentDetails(doc, paymentData, bookingData, rightColumnX + 15, currentY + 40, textDark, textLight, primaryColor, secondaryColor);

      currentY += 140;

      // Amount Summary
      drawAmountSummary(doc, paymentData, bookingData, 50, currentY, doc.page.width - 100, primaryColor, secondaryColor, textDark);

      currentY += 60;

      // Signature Section
      drawSignatureSection(doc, 50, currentY, doc.page.width - 100, borderColor, textDark);

      // Footer
      drawFooter(doc, primaryColor, textLight);

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

/**
 * Draw Background with gradient effect
 */
function drawBackground(doc, primaryColor) {
  // Top gradient background
  doc.rect(0, 0, doc.page.width, 120)
     .fillColor(primaryColor)
     .fill();
  
  // Light background for the rest
  doc.rect(0, 120, doc.page.width, doc.page.height - 120)
     .fillColor('#F8FAFC')
     .fill();
}

/**
 * Draw Header with Logo
 */
function drawHeader(doc, primaryColor, lightColor) {
  const logoPath = path.join(__dirname, '../img/main_logo-small.png');
  
  // Logo placement
  if (fs.existsSync(logoPath)) {
    try {
      doc.image(logoPath, 50, 30, { width: 45, height: 45 });
    } catch (error) {
      console.log('Logo image error:', error.message);
      // Fallback logo
      doc.rect(50, 30, 45, 45)
         .fillColor(lightColor)
         .fill()
         .strokeColor(lightColor)
         .stroke();
      
      doc.fontSize(16)
         .fillColor(primaryColor)
         .font('Helvetica-Bold')
         .text('R', 65, 42);
    }
  }

  // Company Info
  doc.fontSize(20)
     .fillColor(lightColor)
     .font('Helvetica-Bold')
     .text('Rentoora', 110, 35);
  
  doc.fontSize(9)
     .fillColor(lightColor)
     .font('Helvetica')
     .text('Your Trusted Rental Platform', 110, 60)
     .text('support@rentoora.com | +977-9800000000', 110, 75);
}

/**
 * Draw Detail Card Container
 */
function drawDetailCard(doc, x, y, width, height, title, color) {
  // Card container with shadow effect
  doc.rect(x, y, width, height)
     .fillColor('#FFFFFF')
     .fill()
     .strokeColor('#E5E7EB')
     .lineWidth(1)
     .stroke();
  
  // Title bar
  doc.rect(x, y, width, 25)
     .fillColor(color)
     .fill();
  
  doc.fontSize(10)
     .fillColor('#FFFFFF')
     .font('Helvetica-Bold')
     .text(title, x + 10, y + 8);
}

/**
 * Draw Property Details
 */
function drawPropertyDetails(doc, propertyData, bookingData, x, y, textDark, textLight) {
  let currentY = y;
  
  drawCompactLabelValue(doc, 'Property Name:', propertyData.name, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Address:', propertyData.address, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Check-in:', new Date(bookingData.checkInDate).toLocaleDateString(), x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Check-out:', new Date(bookingData.checkOutDate).toLocaleDateString(), x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Type:', propertyData.type, x, currentY, textLight, textDark);
}

/**
 * Draw Customer Details
 */
function drawCustomerDetails(doc, userData, x, y, textDark, textLight) {
  let currentY = y;
  
  drawCompactLabelValue(doc, 'Name:', userData.name, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Email:', userData.email, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Phone:', userData.phone, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Account ID:', userData.accountId || 'N/A', x, currentY, textLight, textDark);
}

/**
 * Draw Owner Details
 */
function drawOwnerDetails(doc, ownerData, x, y, textDark, textLight) {
  let currentY = y;
  
  drawCompactLabelValue(doc, 'Owner Name:', ownerData.name, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Email:', ownerData.email, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Phone:', ownerData.phone, x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Account ID:', ownerData.accountId || 'N/A', x, currentY, textLight, textDark);
}

/**
 * Draw Payment Details
 */
function drawPaymentDetails(doc, paymentData, bookingData, x, y, textDark, textLight, primaryColor, successColor) {
  let currentY = y;
  
  drawCompactLabelValue(doc, 'Method:', paymentData.paymentMethod.toUpperCase(), x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Transaction ID:', paymentData.transactionId || 'N/A', x, currentY, textLight, textDark);
  currentY += 20;
  drawCompactLabelValue(doc, 'Payment Type:', bookingData.paymentType === 'partial' ? 'Token Amount' : 'Full Payment', x, currentY, textLight, textDark);
  currentY += 20;
  
  const statusColor = paymentData.paymentStatus === 'Completed' ? successColor : '#EF4444';
  doc.fontSize(8)
     .font('Helvetica-Bold')
     .fillColor(textLight)
     .text('Status:', x, currentY);
  
  doc.fontSize(8)
     .font('Helvetica-Bold')
     .fillColor(statusColor)
     .text(paymentData.paymentStatus, x + 35, currentY);
}

/**
 * Draw Amount Summary
 */
function drawAmountSummary(doc, paymentData, bookingData, x, y, width, primaryColor, successColor, textDark) {
  const amountPaid = paymentData.amount;
  const totalAmount = bookingData.totalAmount || bookingData.price;
  const remaining = totalAmount - amountPaid;

  doc.rect(x, y, width, 50)
     .fillColor(primaryColor)
     .fill();

  doc.fontSize(16)
     .fillColor('#FFFFFF')
     .font('Helvetica-Bold')
     .text('AMOUNT SUMMARY', x + 20, y + 15);

  // Paid Amount
  doc.fontSize(12)
     .fillColor('#FFFFFF')
     .font('Helvetica')
     .text('Paid Amount:', x + 20, y + 35);

  doc.fontSize(14)
     .fillColor('#FFFFFF')
     .font('Helvetica-Bold')
     .text(`Rs. ${amountPaid.toLocaleString()}`, x + 100, y + 35);

  // Remaining Amount (if any)
  if (remaining > 0) {
    doc.fontSize(10)
       .fillColor('#FECACA')
       .font('Helvetica')
       .text(`Remaining: Rs. ${remaining.toLocaleString()}`, x + width - 150, y + 35);
  }

  // Total Amount
  const totalX = x + width - 120;
  doc.fontSize(18)
     .fillColor('#FFFFFF')
     .font('Helvetica-Bold')
     .text(`Rs. ${totalAmount.toLocaleString()}`, totalX, y + 15);
}

/**
 * Draw Signature Section
 */
function drawSignatureSection(doc, x, y, width, borderColor, textDark) {
  const boxWidth = (width - 20) / 2;
  
  // Customer Signature
  doc.rect(x, y, boxWidth, 50)
     .strokeColor(borderColor)
     .lineWidth(1)
     .stroke();
  
  doc.fontSize(9)
     .fillColor(textDark)
     .font('Helvetica-Bold')
     .text('Customer Signature', x + 15, y + 20);
  
  // Owner Signature
  doc.rect(x + boxWidth + 20, y, boxWidth, 50)
     .strokeColor(borderColor)
     .lineWidth(1)
     .stroke();
  
  doc.fontSize(9)
     .fillColor(textDark)
     .font('Helvetica-Bold')
     .text('Owner Signature', x + boxWidth + 35, y + 20);

  // Digital Note
  doc.fontSize(8)
     .fillColor('#6B7280')
     .font('Helvetica-Oblique')
     .text('Note: No signature required for digitally generated slip', x, y + 60, {
       align: 'center',
       width: width
     });
}

/**
 * Draw Footer
 */
function drawFooter(doc, primaryColor, textLight) {
  const footerY = doc.page.height - 50;
  
  doc.rect(0, footerY, doc.page.width, 50)
     .fillColor('#1F2937')
     .fill();
  
  doc.fontSize(8)
     .fillColor('#9CA3AF')
     .font('Helvetica')
     .text('This is a computer-generated document. No physical signature is required.', 50, footerY + 10, {
       align: 'center',
       width: doc.page.width - 100
     });
  
  doc.text('For any queries, contact us at support@rentoora.com or call +977-9800000000', 50, footerY + 25, {
    align: 'center',
    width: doc.page.width - 100
  });
  
  doc.fontSize(7)
     .fillColor('#6B7280')
     .text('© 2025 Rentoora. All rights reserved.', 50, footerY + 38, {
       align: 'center',
       width: doc.page.width - 100
     });
}

/**
 * Helper: Draw Compact Label-Value Pair
 */
function drawCompactLabelValue(doc, label, value, x, y, labelColor, valueColor) {
  doc.fontSize(8)
     .font('Helvetica-Bold')
     .fillColor(labelColor)
     .text(label, x, y);
  
  doc.fontSize(9)
     .font('Helvetica')
     .fillColor(valueColor)
     .text(value || 'N/A', x + 60, y, { 
       width: 180,
       lineGap: 2
     });
}

export default { generateBookingConfirmationPDF };