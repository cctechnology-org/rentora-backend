import RentalPost from '../../models/rentalPostModel.js';
import { generateAccessUrls } from '../../utils/s3Utils.js';

// Controller for searching rental posts
export const searchRentalPosts = async (req, res) => {
    const { searchTerm, propertyType } = req.query;

    // Create a query object
    const query = {};

    // Check if searchTerm exists and create a regex for case-insensitive search
    if (searchTerm) {
        const regex = new RegExp(searchTerm, 'i'); // Case-insensitive
        query.$or = [
            { 'address.district': regex },
            { 'address.municipality': regex },
            { 'address.landmark': regex },
            { 'postType': regex },
            { 'description': regex }
        ];
    }

    // Check if propertyType exists and add to query
    if (propertyType) {
        query.propertyType = propertyType; // Ensure your model has this field
    }

    try {
        const posts = await RentalPost.find(query).populate('clientId', 'name accountId email');
        
        // Generate signed URLs for each image
        const postsWithUrls = await Promise.all(
            posts.map(async (post) => {
                if (post.images && post.images.length > 0) {
                    try {
                        const signedUrls = await generateAccessUrls(post.images);
                        return { ...post.toObject(), images: signedUrls };
                    } catch (error) {
                        console.error('Error generating URLs for post', post._id, error);
                        return { ...post.toObject(), images: [] };
                    }
                }
                return post;
            })
        );

        res.json(postsWithUrls);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching posts', error });
    }
};
