import express from 'express';
import UserAuth from './userRoute.js';
import Postrouter from './postRoutes.js'
import RentalBooking from './rentalBookings.js'
import favoriteRouter from './rentalFavoriteRoutes.js'
import searchrouter from './postSearchroutes.js'
import interactionRouter from './rentalInteractionRoutes.js'
import paymentRouter from './paymentRoutes.js'
import bookingConfirmationRouter from './bookingConfirmationRoutes.js'
const router = express.Router();
//auth route
router.use('/auth', UserAuth);
router.use('/p1', Postrouter);
router.use('/r2', RentalBooking);
router.use('/f1', favoriteRouter);
router.use('/post-searching', searchrouter)
router.use('/interaction', interactionRouter)
router.use('/payment', paymentRouter)
router.use('/booking-confirmation', bookingConfirmationRouter)


export default router;
