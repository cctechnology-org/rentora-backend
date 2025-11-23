import mongoose from 'mongoose';

const rentalLikeSchema = new mongoose.Schema({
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
}, { timestamps: true });

// Compound index to ensure one like per user per post
rentalLikeSchema.index({ postId: 1, userId: 1 }, { unique: true });

const RentalLike = mongoose.model('RentalLike', rentalLikeSchema);

export default RentalLike;
