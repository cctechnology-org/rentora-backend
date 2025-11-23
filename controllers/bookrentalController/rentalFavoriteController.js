import Favorite from '../../models/rentalFavoritelist.js';
import RentalPost from '../../models/rentalPostModel.js';
import { generateAccessUrls } from '../../utils/s3Utils.js';

// Add a post to favorites
export const addFavorite = async (req, res) => {
    try {
        if (!req.user || !req.userId) {
            return res.status(401).json({ message: 'User not authenticated.' });
        }

        const { postId } = req.body;

        if (!postId) {
            return res.status(400).json({ message: 'Post ID is required.' });
        }

        // Check if post exists
        const post = await RentalPost.findById(postId);
        if (!post) {
            return res.status(404).json({ message: 'Post not found.' });
        }

        // Check if already favorited
        const existingFavorite = await Favorite.findOne({
            userId: req.userId,
            postId: postId
        });

        if (existingFavorite) {
            return res.status(400).json({ message: 'Post already in favorites.' });
        }

        // Create new favorite
        const favorite = new Favorite({
            userId: req.userId,
            postId: postId
        });

        await favorite.save();

        res.status(201).json({ 
            message: 'Post added to favorites successfully.',
            favorite 
        });
    } catch (error) {
        console.error('Error adding favorite:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Remove a post from favorites
export const removeFavorite = async (req, res) => {
    try {
        if (!req.user || !req.userId) {
            return res.status(401).json({ message: 'User not authenticated.' });
        }

        const { postId } = req.params;

        const favorite = await Favorite.findOneAndDelete({
            userId: req.userId,
            postId: postId
        });

        if (!favorite) {
            return res.status(404).json({ message: 'Favorite not found.' });
        }

        res.status(200).json({ message: 'Post removed from favorites successfully.' });
    } catch (error) {
        console.error('Error removing favorite:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Get all favorites for a user
export const getUserFavorites = async (req, res) => {
    try {
        if (!req.user || !req.userId) {
            return res.status(401).json({ message: 'User not authenticated.' });
        }

        const favorites = await Favorite.find({ userId: req.userId })
            .populate({
                path: 'postId',
                populate: {
                    path: 'clientId',
                    select: 'name accountId email phoneNo',
                },
            })
            .sort({ createdAt: -1 });

        if (favorites.length === 0) {
            return res.status(200).json([]);
        }

        // Filter out favorites where postId is null (deleted posts)
        const validFavorites = favorites.filter(fav => fav.postId !== null);

        // Generate signed URLs for images
        const favoritesWithSignedUrls = await Promise.all(validFavorites.map(async (favorite) => {
            if (favorite.postId?.images?.length > 0) {
                try {
                    const signedImages = await generateAccessUrls(favorite.postId.images);
                    return {
                        ...favorite.toObject(),
                        postId: {
                            ...favorite.postId.toObject(),
                            signedImages
                        }
                    };
                } catch (error) {
                    console.error('Error generating signed URLs:', error);
                    return favorite;
                }
            }
            return favorite;
        }));

        res.status(200).json(favoritesWithSignedUrls);
    } catch (error) {
        console.error('Error fetching favorites:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};

// Check if a post is favorited by user
export const checkFavorite = async (req, res) => {
    try {
        if (!req.user || !req.userId) {
            return res.status(401).json({ message: 'User not authenticated.' });
        }

        const { postId } = req.params;

        const favorite = await Favorite.findOne({
            userId: req.userId,
            postId: postId
        });

        res.status(200).json({ isFavorite: !!favorite });
    } catch (error) {
        console.error('Error checking favorite:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};
