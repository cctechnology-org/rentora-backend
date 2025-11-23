import express from 'express';
import {
  addReview,
  getReviews,
  deleteReview,
  toggleLike,
  checkLikeStatus,
  recordView,
  getPostStats,
} from '../controllers/rentalInteractionController/rentalInteractionController.js';
import { auth } from '../middleware/auth.js';

const interactionRouter = express.Router();

// Review routes
interactionRouter.post('/review', auth, addReview);
interactionRouter.get('/reviews/:postId', auth, getReviews);
interactionRouter.delete('/review/:reviewId', auth, deleteReview);

// Like routes
interactionRouter.post('/like', auth, toggleLike);
interactionRouter.get('/like/:postId', auth, checkLikeStatus);

// View routes
interactionRouter.post('/view', auth, recordView);

// Stats route
interactionRouter.get('/stats/:postId', auth, getPostStats);

export default interactionRouter;
