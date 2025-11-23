import RentalPost from '../../models/rentalPostModel.js';
import RentalReview from '../../models/rentalReview.js';
import RentalLike from '../../models/rentalLike.js';
import RentalView from '../../models/rentalView.js';

// Add or update a review
export const addReview = async (req, res) => {
  try {
    const { postId, rating, comment } = req.body;
    const userId = req.userId;

    if (!postId || !rating || !comment) {
      return res.status(400).json({ message: 'Post ID, rating, and comment are required' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5' });
    }

    // Check if post exists
    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user is trying to review their own post
    if (post.clientId.toString() === userId) {
      return res.status(403).json({ message: 'You cannot review your own post' });
    }

    // Check if user already reviewed this post
    let review = await RentalReview.findOne({ postId, userId });

    if (review) {
      // Update existing review
      review.rating = rating;
      review.comment = comment;
      await review.save();
    } else {
      // Create new review
      review = await RentalReview.create({
        postId,
        userId,
        rating,
        comment,
      });
    }

    // Recalculate average rating and count
    const reviews = await RentalReview.find({ postId });
    const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = totalRating / reviews.length;

    await RentalPost.findByIdAndUpdate(postId, {
      averageRating: averageRating.toFixed(1),
      reviewsCount: reviews.length,
    });

    // Populate user info
    await review.populate('userId', 'name email');

    res.status(200).json({
      message: 'Review submitted successfully',
      review,
    });
  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).json({ message: 'Error adding review', error: error.message });
  }
};

// Get reviews for a post
export const getReviews = async (req, res) => {
  try {
    const { postId } = req.params;

    const reviews = await RentalReview.find({ postId })
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json(reviews);
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ message: 'Error fetching reviews', error: error.message });
  }
};

// Delete a review (only by the review author)
export const deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.userId;

    const review = await RentalReview.findById(reviewId);
    if (!review) {
      return res.status(404).json({ message: 'Review not found' });
    }

    // Check if user is the review author
    if (review.userId.toString() !== userId) {
      return res.status(403).json({ message: 'You can only delete your own reviews' });
    }

    const postId = review.postId;
    await RentalReview.findByIdAndDelete(reviewId);

    // Recalculate average rating and count
    const reviews = await RentalReview.find({ postId });
    const averageRating = reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : 0;

    await RentalPost.findByIdAndUpdate(postId, {
      averageRating,
      reviewsCount: reviews.length,
    });

    res.status(200).json({ message: 'Review deleted successfully' });
  } catch (error) {
    console.error('Error deleting review:', error);
    res.status(500).json({ message: 'Error deleting review', error: error.message });
  }
};

// Toggle like on a post
export const toggleLike = async (req, res) => {
  try {
    const { postId } = req.body;
    const userId = req.userId;

    if (!postId) {
      return res.status(400).json({ message: 'Post ID is required' });
    }

    // Check if post exists
    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user already liked this post
    const existingLike = await RentalLike.findOne({ postId, userId });

    if (existingLike) {
      // Unlike
      await RentalLike.findByIdAndDelete(existingLike._id);
      const likesCount = await RentalLike.countDocuments({ postId });
      await RentalPost.findByIdAndUpdate(postId, { likesCount });

      res.status(200).json({
        message: 'Post unliked',
        isLiked: false,
        likesCount,
      });
    } else {
      // Like
      await RentalLike.create({ postId, userId });
      const likesCount = await RentalLike.countDocuments({ postId });
      await RentalPost.findByIdAndUpdate(postId, { likesCount });

      res.status(200).json({
        message: 'Post liked',
        isLiked: true,
        likesCount,
      });
    }
  } catch (error) {
    console.error('Error toggling like:', error);
    res.status(500).json({ message: 'Error toggling like', error: error.message });
  }
};

// Check if user liked a post
export const checkLikeStatus = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.userId;

    const like = await RentalLike.findOne({ postId, userId });
    const likesCount = await RentalLike.countDocuments({ postId });

    res.status(200).json({
      isLiked: !!like,
      likesCount,
    });
  } catch (error) {
    console.error('Error checking like status:', error);
    res.status(500).json({ message: 'Error checking like status', error: error.message });
  }
};

// Record a view
export const recordView = async (req, res) => {
  try {
    const { postId } = req.body;
    const userId = req.userId;

    if (!postId) {
      return res.status(400).json({ message: 'Post ID is required' });
    }

    // Check if post exists
    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Don't count views on own posts
    if (post.clientId.toString() === userId) {
      return res.status(200).json({
        message: 'View not counted (own post)',
        viewsCount: post.viewsCount,
      });
    }

    // Check if user already viewed this post
    const existingView = await RentalView.findOne({ postId, userId });

    if (!existingView) {
      // Create new view record
      await RentalView.create({ postId, userId });
      const viewsCount = await RentalView.countDocuments({ postId });
      await RentalPost.findByIdAndUpdate(postId, { viewsCount });

      res.status(200).json({
        message: 'View recorded',
        viewsCount,
      });
    } else {
      // View already exists, don't count again
      res.status(200).json({
        message: 'View already recorded',
        viewsCount: post.viewsCount,
      });
    }
  } catch (error) {
    console.error('Error recording view:', error);
    res.status(500).json({ message: 'Error recording view', error: error.message });
  }
};

// Get post statistics
export const getPostStats = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.userId;

    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user liked this post
    const isLiked = await RentalLike.exists({ postId, userId });

    // Check if user reviewed this post
    const userReview = await RentalReview.findOne({ postId, userId });

    // Check if user is the post owner
    const isOwner = post.clientId.toString() === userId;

    res.status(200).json({
      viewsCount: post.viewsCount,
      likesCount: post.likesCount,
      averageRating: post.averageRating,
      reviewsCount: post.reviewsCount,
      isLiked: !!isLiked,
      userReview,
      isOwner,
    });
  } catch (error) {
    console.error('Error fetching post stats:', error);
    res.status(500).json({ message: 'Error fetching post stats', error: error.message });
  }
};
