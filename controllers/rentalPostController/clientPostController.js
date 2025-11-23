// controllers/clientPostController.js
import RentalPost from '../../models/rentalPostModel.js';
import fs from 'fs';
import path from 'path';
import { 
  generatePresignedUrl, 
  deleteFileFromS3, 
  generateAccessUrl
} from '../../utils/s3Utils.js';


// Get upload URLs for S3 direct upload
export const getUploadUrls = async (req, res) => {
  try {
    const { fileNames, fileTypes } = req.body;
    
    if (!fileNames || !fileTypes || fileNames.length !== fileTypes.length) {
      return res.status(400).json({ 
        message: 'Invalid file data',
        details: { fileNames, fileTypes }
      });
    }

    const uploadData = await Promise.all(
      fileNames.map(async (fileName, index) => {
        const fileType = fileTypes[index];
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileExtension = fileName.split('.').pop();
        const key = `rental-posts/${req.userId}/${uniqueSuffix}.${fileExtension}`;

        const uploadUrl = await generatePresignedUrl(key, fileType);
        return { 
          fileName, 
          uploadUrl, 
          key,
          accessUrl: `https://${process.env.AWS_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`
        };
      })
    );

    res.status(200).json({ uploadData });
  } catch (error) {
    console.error('Error generating upload URLs:', error);
    res.status(500).json({ 
      message: 'Error generating upload URLs', 
      error: error.message
    });
  }
};
// Update createClientPost function
export const createClientPost = async (req, res) => {
  let imageUrls = [];
  try {
    const { 
      category,
      type,
      propertyName,
      description, 
      price, 
      address, 
      landmark, 
      imageUrls: submittedImageUrls,
      bedrooms,
      maxPersons,
      area,
      isCommonBathroom,
      hasKitchen,
      hasParking,
      hasWater
    } = req.body;
    const userId = req.userId;

    // Parse the address object
    const addressObj = JSON.parse(address);
    const { province, district, municipality } = addressObj;

    // Validate input fields
    if (!category || !type || !propertyName || !price || !province || !district || !municipality || isNaN(price)) {
      // Clean up any uploaded images if validation fails
      if (submittedImageUrls?.length > 0) {
        await Promise.all(submittedImageUrls.map(url => deleteFileFromS3(url)));
      }
      return res.status(400).json({ message: 'Please fill out all fields correctly.' });
    }

    // Validate images
    if (!submittedImageUrls || submittedImageUrls.length === 0) {
      return res.status(400).json({ message: 'At least one image is required' });
    }

    // Parse description (can be array or string)
    let descriptionArray = [];
    if (typeof description === 'string') {
      try {
        descriptionArray = JSON.parse(description);
      } catch {
        descriptionArray = [description];
      }
    } else if (Array.isArray(description)) {
      descriptionArray = description;
    }

    imageUrls = submittedImageUrls;

    const newPost = new RentalPost({
      clientId: userId,
      category,
      postType: type,
      propertyName,
      description: descriptionArray,
      price: Number(price),
      address: {
        province,
        district,
        municipality,
        landmark: landmark || '',
      },
      images: imageUrls,
      bedrooms: bedrooms ? Number(bedrooms) : undefined,
      maxPersons: maxPersons ? Number(maxPersons) : undefined,
      area: area ? Number(area) : undefined,
      isCommonBathroom: isCommonBathroom !== undefined ? Boolean(isCommonBathroom) : undefined,
      hasKitchen: hasKitchen !== undefined ? Boolean(hasKitchen) : undefined,
      hasParking: hasParking !== undefined ? Boolean(hasParking) : undefined,
      hasWater: hasWater !== undefined ? Boolean(hasWater) : undefined,
      status: 'Not Booked',
    });

    await newPost.save();
    res.status(201).json({ message: 'Post created successfully', post: newPost });
  } catch (error) {
    console.error('Error creating post:', error);
    // Clean up any uploaded images if post creation fails
    if (imageUrls.length > 0) {
      await Promise.all(imageUrls.map(url => deleteFileFromS3(url)));
    }
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
// Update a post
export const updateClientPost = async (req, res) => {
  try {
    const { 
      postType,
      propertyName,
      description,
      price,
      bedrooms,
      maxPersons,
      area,
      isCommonBathroom,
      hasKitchen,
      hasParking,
      hasWater
    } = req.body;  
    const userId = req.userId;
    const postId = req.params.id;

    // Find the post
    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check authorization
    if (post.clientId.toString() !== userId) {
      return res.status(403).json({ message: 'Unauthorized action' });
    }

    // Update fields if they are present
    if (postType !== undefined) post.postType = postType;
    if (propertyName !== undefined) post.propertyName = propertyName;
    if (description !== undefined) {
      // Parse description if it's a string
      if (typeof description === 'string') {
        try {
          post.description = JSON.parse(description);
        } catch {
          post.description = [description];
        }
      } else if (Array.isArray(description)) {
        post.description = description;
      }
    }
    if (price !== undefined) post.price = Number(price);
    if (bedrooms !== undefined) post.bedrooms = Number(bedrooms);
    if (maxPersons !== undefined) post.maxPersons = Number(maxPersons);
    if (area !== undefined) post.area = Number(area);
    if (isCommonBathroom !== undefined) post.isCommonBathroom = Boolean(isCommonBathroom);
    if (hasKitchen !== undefined) post.hasKitchen = Boolean(hasKitchen);
    if (hasParking !== undefined) post.hasParking = Boolean(hasParking);
    if (hasWater !== undefined) post.hasWater = Boolean(hasWater);

    // Save the updated post
    await post.save();

    res.status(200).json({ message: 'Post updated successfully', post });
  } catch (error) {
    console.error('Error updating post:', error.message);
    res.status(500).json({ message: 'Internal server error' });
  }
};

export const getClientPostById = async (req, res) => {
  try {
    const userId = req.userId;
    const postId = req.params.id;
    
    const post = await RentalPost.findById(postId);
    
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }
    
    // Check authorization
    if (post.clientId.toString() !== userId) {
      return res.status(403).json({ message: 'Unauthorized action' });
    }
    
    // Generate signed URLs for images
    if (post.images && post.images.length > 0) {
      try {
        const signedImageUrls = await Promise.all(
          post.images.map(imageKey => generateAccessUrl(imageKey))
        );
        
        return res.json({
          ...post.toObject(),
          images: signedImageUrls
        });
      } catch (error) {
        console.error('Error generating image URLs:', error);
        return res.json(post);
      }
    }
    
    res.json(post);
  } catch (error) {
    console.error('Error fetching post:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getClientPosts = async (req, res) => {
  try {
    const userId = req.userId;
    const posts = await RentalPost.find({ clientId: userId });
    
    // Generate signed URLs for ALL images of each post
    const postsWithImageUrls = await Promise.all(posts.map(async post => {
      if (post.images && post.images.length > 0) {
        try {
          // Generate signed URLs for all images
          const signedImageUrls = await Promise.all(
            post.images.map(imageKey => generateAccessUrl(imageKey))
          );
          
          return {
            ...post.toObject(),
            images: signedImageUrls // Replace with signed URLs for all images
          };
        } catch (error) {
          console.error('Error generating image URLs:', error);
          return {
            ...post.toObject(),
            images: []
          };
        }
      }
      return post.toObject();
    }));

    res.status(200).json(postsWithImageUrls);
  } catch (error) {
    console.error('Error fetching posts:', error.message);
    res.status(500).json({ message: 'Internal server error' });
  }
};

// Delete a post
export const deleteClientPost = async (req, res) => {
  try {
    const postId = req.params.id;
    const userId = req.userId;

    // Find the post
    const post = await RentalPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check authorization
    if (post.clientId.toString() !== userId) {
      return res.status(403).json({ message: 'Unauthorized action' });
    }

    // Check if post is booked
    if (post.status === "Booked") {
      return res.status(400).json({ message: 'Cannot delete a booked post' });
    }

    // Delete all associated images from S3
    if (post.images && post.images.length > 0) {
      await Promise.all(post.images.map(imageUrl => deleteFileFromS3(imageUrl)));
    }

    // Delete the post
    await RentalPost.deleteOne({ _id: postId });

    return res.status(200).json({ message: 'Post and associated images deleted successfully' });
  } catch (error) {
    console.error('Error in deleteClientPost:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};
