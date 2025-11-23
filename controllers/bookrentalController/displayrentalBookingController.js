// controllers/orderController.js
import Order from '../../models/RentalBookings.js';
import RentalPost from '../../models/rentalPostModel.js';
import jwt from 'jsonwebtoken';
import { generateAccessUrls } from '../../utils/s3Utils.js';



// In getOrderController.js
export const getUserOrders = async (req, res) => {
    try {
        if (!req.user || !req.userId) {
            return res.status(401).json({ message: 'User not authenticated.' });
        }

        const orders = await Order.find({ userId: req.userId })
            .populate({
                path: 'postId',
                populate: {
                    path: 'clientId',
                    select: 'name accountId email phoneNo',
                },
            });

        // Return empty array instead of 404 error when no orders found
        if (orders.length === 0) {
            return res.status(200).json([]);
        }

        // Generate signed URLs for images
        const ordersWithSignedUrls = await Promise.all(orders.map(async (order) => {
            if (order.postId?.images?.length > 0) {
                try {
                    const signedImages = await generateAccessUrls(order.postId.images);
                    return {
                        ...order.toObject(),
                        postId: {
                            ...order.postId.toObject(),
                            signedImages
                        }
                    };
                } catch (error) {
                    console.error('Error generating signed URLs:', error);
                    return order;
                }
            }
            return order;
        }));

        res.status(200).json(ordersWithSignedUrls);
    } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

export const getMyBookedOrders = async (req, res) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) return res.status(401).json({ message: 'Unauthorized' });

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const clientId = decoded.id;

        const rentalPosts = await RentalPost.find({ clientId });

        if (!rentalPosts.length) {
            return res.status(404).json({ message: 'No rental posts found for this user.' });
        }

        const orders = await Order.find({
            postId: { $in: rentalPosts.map(post => post._id) },
            orderStatus: { $in: ['Order Confirmed', 'Order Canceled'] },
        })
        .populate('postId', 'postType price address images description')
        .populate('userId', 'name accountId phoneNo');

        if (orders.length === 0) {
            return res.status(404).json({ message: 'No orders received.' });
        }

        // Generate signed URLs for images
        const ordersWithSignedUrls = await Promise.all(orders.map(async (order) => {
            if (order.postId?.images?.length > 0) {
                try {
                    const signedImages = await generateAccessUrls(order.postId.images);
                    return {
                        ...order.toObject(),
                        postId: {
                            ...order.postId.toObject(),
                            signedImages
                        }
                    };
                } catch (error) {
                    console.error('Error generating signed URLs:', error);
                    return order;
                }
            }
            return order;
        }));

        res.status(200).json(ordersWithSignedUrls);
    } catch (error) {
        console.error("Error fetching booked orders:", error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};








