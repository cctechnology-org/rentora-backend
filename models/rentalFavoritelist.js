import mongoose from 'mongoose';

const favoriteSchema = new mongoose.Schema({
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
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

// Create a compound index to ensure a user can't favorite the same post twice
favoriteSchema.index({ userId: 1, postId: 1 }, { unique: true });

const Favorite = mongoose.model('Favorite', favoriteSchema);

export default Favorite;
