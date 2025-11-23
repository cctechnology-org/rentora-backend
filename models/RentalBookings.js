import mongoose from 'mongoose';

const orderSchema = new mongoose.Schema({
    orderId: {
        type: String,
        required: true,
        unique: true,
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User', 
        required: true,
    },
    postId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'RentalPost', 
        required: true,
    },
    userName: {
        type: String,
        required: true,
    },
    accountId: {
        type: String,
        required: true,
    },
    paymentMethod: {
        type: String,
        enum: ['cash', 'khalti', 'nepalpay'],
        required: true,
    },
    paymentType: {
        type: String,
        enum: ['full', 'partial'],
        required: true,
        default: 'full',
    },
    totalAmount: {
        type: Number,
        required: true,
    },
    paidAmount: {
        type: Number,
        required: true,
    },
    remainingAmount: {
        type: Number,
        default: 0,
    },
    tokenPercentage: {
        type: Number,
        default: 30, // Default 30% token amount
    },
    transactionId: {
        type: String,
        default: null,
    },
    paymentStatus: {
        type: String,
        enum: ['Paid', 'Partially Paid', 'Not Paid'],
        default: 'Not Paid',
    },
    orderStatus: {
        type: String,
        enum: ['Order Confirmed', 'Order Canceled'],
        default: 'Order Confirmed',
    },
    canceledBy: {
        type: String, 
        default: null,
    },
    canceledById: {
        type: mongoose.Schema.Types.ObjectId, // ID of the user who canceled the order
        ref: 'User', // Reference to the User model
        default: null,
    },
    canceledAccountId: { // Field to store the account ID of the user who canceled the order
        type: String,
        default: null,
    },
    propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'RentalPost',
        required: true,
    },
    checkInDate: {
        type: Date,
        required: true,
    },
    checkOutDate: {
        type: Date,
        required: true,
    },
    duration: {
        type: Number,
        default: 1,
    },
    price: {
        type: Number,
        required: true,
    },
    bookingConfirmationPDF: {
        s3Key: {
            type: String,
            default: null,
        },
        url: {
            type: String,
            default: null,
        },
        fileName: {
            type: String,
            default: null,
        },
        generatedAt: {
            type: Date,
            default: null,
        },
        urlGeneratedAt: {
            type: Date,
            default: null,
        },
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
    updatedAt: {
        type: Date,
        default: Date.now,
    },
});

orderSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

const Order = mongoose.model('Order', orderSchema);

export default Order;
