import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

// Check if S3 is configured
const isS3Configured = !!(
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_BUCKET_NAME
);

// Initialize S3 Client only if configured
let s3Client = null;
if (isS3Configured) {
  s3Client = new S3Client({
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  });
}

const BUCKET_NAME = process.env.AWS_BUCKET_NAME;
const LOCAL_PDF_DIR = path.join(__dirname, '../uploads/booking-confirmations');

/**
 * Upload PDF to S3
 * @param {Buffer} pdfBuffer - PDF file buffer
 * @param {string} fileName - File name
 * @param {string} folder - Folder path in S3
 * @returns {Promise<Object>} Upload result with S3 key and URL
 */
export const uploadPDFToS3 = async (pdfBuffer, fileName, folder = 'booking-confirmations') => {
  try {
    // If S3 is configured, upload to S3
    if (isS3Configured && s3Client) {
      console.log('Uploading PDF to S3...');
      const key = `${folder}/${Date.now()}-${fileName}`;
      
      const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: pdfBuffer,
        ContentType: 'application/pdf',
        ContentDisposition: 'inline', // Display in browser instead of download
        Metadata: {
          uploadedAt: new Date().toISOString(),
          type: 'booking-confirmation',
        },
      });

      await s3Client.send(command);

      // Generate signed URL (valid for 7 days)
      const signedUrl = await getSignedUrl(
        s3Client,
        new GetObjectCommand({
          Bucket: BUCKET_NAME,
          Key: key,
        }),
        { expiresIn: 7 * 24 * 60 * 60 } // 7 days
      );

      console.log('PDF uploaded to S3 successfully');
      return {
        success: true,
        key,
        url: signedUrl,
        bucket: BUCKET_NAME,
        fileName,
        storage: 's3',
      };
    } else {
      // Fallback: Save to local storage
      console.warn('S3 not configured. Saving PDF locally...');
      
      // Create directory if it doesn't exist
      if (!fs.existsSync(LOCAL_PDF_DIR)) {
        fs.mkdirSync(LOCAL_PDF_DIR, { recursive: true });
      }

      const localFileName = `${Date.now()}-${fileName}`;
      const localPath = path.join(LOCAL_PDF_DIR, localFileName);
      
      // Write PDF to local file
      fs.writeFileSync(localPath, pdfBuffer);

      // Generate local URL (will be served by Express static middleware)
      const localUrl = `${process.env.FRONTEND_URL || 'http://localhost:5000'}/uploads/booking-confirmations/${localFileName}`;

      console.log('PDF saved locally:', localPath);
      return {
        success: true,
        key: `local/${localFileName}`,
        url: localUrl,
        bucket: 'local-storage',
        fileName: localFileName,
        storage: 'local',
        localPath,
      };
    }
  } catch (error) {
    console.error('PDF Upload Error:', error);
    throw new Error(`Failed to upload PDF: ${error.message}`);
  }
};

/**
 * Get Signed URL for existing S3 object
 * @param {string} key - S3 object key
 * @param {number} expiresIn - URL expiration time in seconds (default: 7 days)
 * @returns {Promise<string>} Signed URL
 */
export const getS3SignedUrl = async (key, expiresIn = 7 * 24 * 60 * 60) => {
  try {
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn });
    return signedUrl;
  } catch (error) {
    console.error('Get Signed URL Error:', error);
    throw new Error(`Failed to generate signed URL: ${error.message}`);
  }
};

/**
 * Delete PDF from S3
 * @param {string} key - S3 object key
 * @returns {Promise<boolean>} Success status
 */
export const deletePDFFromS3 = async (key) => {
  try {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const command = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    await s3Client.send(command);
    return true;
  } catch (error) {
    console.error('S3 Delete Error:', error);
    throw new Error(`Failed to delete PDF from S3: ${error.message}`);
  }
};

export default {
  uploadPDFToS3,
  getS3SignedUrl,
  deletePDFFromS3,
};
