import mongoose from 'mongoose';

const rentalViewSchema = new mongoose.Schema({
  postId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RentalPost',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  viewedAt: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

// Compound index to ensure one view record per user per post
rentalViewSchema.index({ postId: 1, userId: 1 }, { unique: true });

const RentalView = mongoose.model('RentalView', rentalViewSchema);

export default RentalView;
