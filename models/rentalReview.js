import mongoose from 'mongoose';

const rentalReviewSchema = new mongoose.Schema({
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
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  comment: {
    type: String,
    required: true,
    trim: true,
  },
}, { timestamps: true });

// Compound index to ensure one review per user per post
rentalReviewSchema.index({ postId: 1, userId: 1 }, { unique: true });

const RentalReview = mongoose.model('RentalReview', rentalReviewSchema);

export default RentalReview;
