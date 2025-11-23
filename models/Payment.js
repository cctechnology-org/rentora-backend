import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  orderId: {
    type: String,
    required: true,
    index: true,
  },
  paymentMethod: {
    type: String,
    enum: ['khalti', 'nepalpay', 'cash'],
    required: true,
  },
  amount: {
    type: Number,
    required: true,
  },
  amountInPaisa: {
    type: Number,
  },
  transactionId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  paymentStatus: {
    type: String,
    enum: ['Initiated', 'Pending', 'Completed', 'Failed', 'Refunded', 'Expired'],
    default: 'Initiated',
  },
  paymentData: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  verifiedAt: {
    type: Date,
    default: null,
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

paymentSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;
