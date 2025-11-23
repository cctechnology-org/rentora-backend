import { 
  deleteFileFromS3, 
} from '../../utils/s3Utils.js';


export const deleteFile = async (req, res) => {
  try {
    const { key } = req.query;
    if (!key) {
      return res.status(400).json({ message: 'File key is required' });
    }
    
    await deleteFileFromS3(key);
    res.status(200).json({ message: 'File deleted successfully' });
  } catch (error) {
    res.status(500).json({ 
      message: 'Error deleting file', 
      error: error.message 
    });
  }
};