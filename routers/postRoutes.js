import express from 'express';
import {
  createClientPost,
  getClientPosts,
  getClientPostById,
  deleteClientPost,
  updateClientPost,
  getUploadUrls
} from '../controllers/rentalPostController/clientPostController.js';
import { generateAccessUrl } from '../utils/s3Utils.js';
import {auth} from '../middleware/auth.js';

const Postrouter = express.Router();
// Route to get upload URLs
Postrouter.post('/upload-urls', auth, getUploadUrls);



// Add this new route
Postrouter.post('/generate-access-url', auth, async (req, res) => {
  try {
    const { key } = req.body;
    if (!key) {
      return res.status(400).json({ message: 'Key is required' });
    }
    
    const url = await generateAccessUrl(key);
    res.json({ url });
  } catch (error) {
    console.error('Error generating access URL:', error);
    res.status(500).json({ message: 'Error generating access URL', error: error.message });
  }
});
// Route to create a post
Postrouter.post('/post', auth, createClientPost);

// Route to get posts created by the logged-in user
Postrouter.get('/post', auth, getClientPosts);

// Route to get a single post by ID
Postrouter.get('/posts/:id', auth, getClientPostById);

// Route to delete a post
Postrouter.delete('/posts/:id', auth, deleteClientPost);
Postrouter.put('/posts/:id', auth, updateClientPost);

export default Postrouter;