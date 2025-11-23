import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import dotenv from 'dotenv';

dotenv.config();

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  maxAttempts: 3,
  retryMode: 'standard'
});

/**
 * Generates a pre-signed URL for uploading files
 * @param {string} key - The S3 object key
 * @param {string} contentType - The MIME type of the file
 * @returns {Promise<string>} - The pre-signed URL
 */
export const generatePresignedUrl = async (key, contentType) => {
  const params = {
    Bucket: process.env.AWS_BUCKET_NAME,
    Key: key,
    ContentType: contentType
  };

  const command = new PutObjectCommand(params);
  return await getSignedUrl(s3Client, command, { 
    expiresIn: 60 * 5, // 5 minutes
    signableHeaders: new Set(['Content-Type'])
  });
};

/**
 * Generates a pre-signed URL for accessing private files
 * @param {string} key - The S3 object key
 * @param {number} [expiresIn=3600] - URL expiration time in seconds (default: 1 hour)
 * @returns {Promise<string>} - The pre-signed URL
 */
export const generateAccessUrl = async (key, expiresIn = 86400) => {
  try {
    const cleanKey = getKeyFromUrl(key);
    
    const params = {
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: cleanKey,
    };

    const command = new GetObjectCommand(params);
    const url = await getSignedUrl(s3Client, command, { 
      expiresIn,
      signableHeaders: new Set(['host'])
    });
    
    return url;
  } catch (error) {
    console.error('Error generating URL:', error);
    throw error;
  }
};


// Add this to your s3Utils.js
export const generateBatchAccessUrls = async (keys, expirySeconds = 86400) => {
  try {
    const urlPromises = keys.map(key => {
      if (!key) return Promise.resolve(null);
      return generateAccessUrl(key, expirySeconds);
    });
    
    return await Promise.all(urlPromises);
  } catch (error) {
    console.error('Error generating batch access URLs:', error);
    throw error;
  }
};

// In s3Utils.js
export const generateAccessUrls = async (imageKeys, expiresIn = 86400) => {
  try {
    const urls = await Promise.all(
      imageKeys.map(async (key) => {
        const cleanKey = getKeyFromUrl(key);
        const params = {
          Bucket: process.env.AWS_BUCKET_NAME,
          Key: cleanKey,
        };
        const command = new GetObjectCommand(params);
        return await getSignedUrl(s3Client, command, { expiresIn });
      })
    );
    return urls;
  } catch (error) {
    console.error('Error generating URLs:', error);
    throw error;
  }
};
/**
 * Deletes a file from S3
 * @param {string} fileUrl - The file URL or key
 * @returns {Promise<void>}
 */
export const deleteFileFromS3 = async (fileUrl) => {
  if (!fileUrl) return;
  
  try {
    const key = getKeyFromUrl(fileUrl);
    const deleteParams = {
      Bucket: process.env.AWS_BUCKET_NAME,
      Key: key,
    };
    
    await s3Client.send(new DeleteObjectCommand(deleteParams));
    console.log(`Successfully deleted file: ${key}`);
  } catch (error) {
    console.error('Error deleting file from S3:', error);
    throw error;
  }
};

/**
 * Extracts the S3 key from a URL
 * @param {string} url - The S3 URL
 * @returns {string} - The S3 object key
 */
export const getKeyFromUrl = (url) => {
  try {
    const urlObj = new URL(url);
    return urlObj.pathname.substring(1);
  } catch {
    return url; // fallback if it's not a URL but already a key
  }
};

export default {
  generatePresignedUrl,
  generateAccessUrl,
  deleteFileFromS3,
  generateAccessUrls,
  getKeyFromUrl
};