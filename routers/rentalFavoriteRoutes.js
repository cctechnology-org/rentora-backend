import express from 'express';
import {authenticateToken} from '../middleware/auth.js';
import {
    addFavorite,
    removeFavorite,
    getUserFavorites,
    checkFavorite
} from '../controllers/bookrentalController/rentalFavoriteController.js';

const favoriteRouter = express.Router();

// All routes require authentication
favoriteRouter.post('/add', authenticateToken, addFavorite);
favoriteRouter.delete('/remove/:postId', authenticateToken, removeFavorite);
favoriteRouter.get('/user-favorites', authenticateToken, getUserFavorites);
favoriteRouter.get('/check/:postId', authenticateToken, checkFavorite);

export default favoriteRouter;
