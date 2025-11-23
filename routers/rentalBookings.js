// routes/orderRouter.js
import express from 'express';
import {authenticateToken} from '../middleware/auth.js';
import {
    getAllRentalPosts,
    getPostById,
    createOrder,
    updatePostStatus,
    cancelOrder
} from '../controllers/bookrentalController/rentalBookingController.js' // Ensure you have this controller file
import { getUserOrders, getMyBookedOrders } from '../controllers/bookrentalController/displayrentalBookingController.js';

const RentalBooking = express.Router();

// Define the routes
RentalBooking.get('/display-posts', getAllRentalPosts);
RentalBooking.get("/post/:id", getPostById);
RentalBooking.post('/post/:postId', authenticateToken, updatePostStatus); // Ensure this is protected
RentalBooking.post('/create', authenticateToken, createOrder);
RentalBooking.put('/orders/:orderId/cancel', authenticateToken, cancelOrder); // Cancellation route
RentalBooking.get('/user-orders', authenticateToken, getUserOrders); // Make sure this route is protected
RentalBooking.get('/my-booked-orders', authenticateToken, getMyBookedOrders);

export default RentalBooking;
