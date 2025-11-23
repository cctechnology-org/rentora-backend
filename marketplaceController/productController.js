import MarketplaceProduct from '../models/MarketplaceProduct.js';
import MarketplaceCategory from '../models/MarketplaceCategory.js';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import { generateAccessUrls } from '../utils/s3Utils.js';

// Initialize S3 client
const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'ap-south-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

// Upload image to S3
const uploadToS3 = async (file, folder = 'marketplace') => {
  const fileExtension = file.originalname.split('.').pop();
  const fileName = `${folder}/${uuidv4()}.${fileExtension}`;

  const params = {
    Bucket: process.env.AWS_BUCKET_NAME || process.env.S3_BUCKET_NAME,
    Key: fileName,
    Body: file.buffer,
    ContentType: file.mimetype,
  };

  try {
    await s3Client.send(new PutObjectCommand(params));
    return fileName;
  } catch (error) {
    console.error('S3 upload error:', error);
    throw error;
  }
};

// Create a new product
export const createProduct = async (req, res) => {
  try {
    const {
      category,
      productName,
      description,
      price,
      condition,
      stock,
      brand,
      model,
      warranty,
      specifications,
      sizes,
      colors,
      material,
      gender,
      dimensions,
      weight,
      author,
      publisher,
      isbn,
      pages,
      language,
      customFields,
      tags,
      discount,
      location,
    } = req.body;

    // Get vendorId from authenticated user or request body
    let vendorId = req.user?._id || req.body.vendorId;
    
    // If no vendorId, use a default test vendor ID (for development)
    if (!vendorId) {
      // Create a valid MongoDB ObjectId for testing
      vendorId = '507f1f77bcf86cd799439011'; // Test vendor ID
      console.log('Using test vendor ID for development');
    }

    // Validate required fields
    if (!productName || !price || !condition) {
      return res.status(400).json({
        success: false,
        message: 'Product name, price, and condition are required',
      });
    }

    // Handle fallback category IDs (convert to valid ObjectId or use default)
    let validCategoryId = category;
    
    // If category is a fallback ID (like "1", "2", etc.), use a default category or skip validation
    if (category && category.length < 24) {
      console.log('Fallback category detected, using default category');
      // Get first available category or create a default one
      const defaultCategory = await MarketplaceCategory.findOne();
      if (defaultCategory) {
        validCategoryId = defaultCategory._id;
      } else {
        // No categories exist, create a default one
        const newCategory = new MarketplaceCategory({
          name: 'General',
          slug: 'general',
          icon: 'apps',
          color: '#4A90E2',
          description: 'General products',
        });
        await newCategory.save();
        validCategoryId = newCategory._id;
      }
    } else if (category && category.length === 24) {
      // Validate category exists (only if it's a valid MongoDB ObjectId)
      const categoryExists = await MarketplaceCategory.findById(category);
      if (!categoryExists) {
        return res.status(404).json({
          success: false,
          message: 'Category not found. Please seed the database with: node scripts/seedMarketplaceCategories.js',
        });
      }
    } else if (!category) {
      return res.status(400).json({
        success: false,
        message: 'Category is required',
      });
    }

    // Handle image uploads
    let images = [];
    if (req.files && req.files.length > 0) {
      const uploadPromises = req.files.map(file => uploadToS3(file, 'marketplace'));
      images = await Promise.all(uploadPromises);
    }

    // Parse JSON fields if they come as strings
    const parsedDescription = typeof description === 'string' ? JSON.parse(description) : description;
    const parsedSizes = sizes ? (typeof sizes === 'string' ? JSON.parse(sizes) : sizes) : undefined;
    const parsedColors = colors ? (typeof colors === 'string' ? JSON.parse(colors) : colors) : undefined;
    const parsedDimensions = dimensions ? (typeof dimensions === 'string' ? JSON.parse(dimensions) : dimensions) : undefined;
    const parsedWeight = weight ? (typeof weight === 'string' ? JSON.parse(weight) : weight) : undefined;
    const parsedSpecifications = specifications ? (typeof specifications === 'string' ? JSON.parse(specifications) : specifications) : undefined;
    const parsedCustomFields = customFields ? (typeof customFields === 'string' ? JSON.parse(customFields) : customFields) : undefined;
    const parsedTags = tags ? (typeof tags === 'string' ? JSON.parse(tags) : tags) : undefined;
    const parsedLocation = location ? (typeof location === 'string' ? JSON.parse(location) : location) : undefined;

    const product = new MarketplaceProduct({
      vendorId,
      category: validCategoryId,
      productName,
      description: parsedDescription,
      price,
      images,
      condition,
      stock,
      brand,
      model,
      warranty,
      specifications: parsedSpecifications,
      sizes: parsedSizes,
      colors: parsedColors,
      material,
      gender,
      dimensions: parsedDimensions,
      weight: parsedWeight,
      author,
      publisher,
      isbn,
      pages,
      language,
      customFields: parsedCustomFields,
      tags: parsedTags,
      discount,
      location: parsedLocation,
    });

    await product.save();

    // Populate vendor and category details
    await product.populate('vendorId', 'name email phoneNo');
    await product.populate('category', 'name icon color');

    // Generate signed URLs for images
    let signedImages = [];
    if (product.images && product.images.length > 0) {
      try {
        signedImages = await generateAccessUrls(product.images, 86400); // 24 hours
      } catch (error) {
        console.error('Error generating signed URLs:', error);
      }
    }

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      product: {
        ...product.toObject(),
        signedImages,
      },
    });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create product',
      error: error.message,
    });
  }
};

// Get all products with filters
export const getAllProducts = async (req, res) => {
  try {
    const {
      category,
      minPrice,
      maxPrice,
      condition,
      search,
      sortBy,
      page = 1,
      limit = 20,
      vendorId,
    } = req.query;

    // Build filter query
    const filter = { status: { $ne: 'Discontinued' } };

    if (category) filter.category = category;
    if (condition) filter.condition = condition;
    if (vendorId) filter.vendorId = vendorId;
    
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    if (search) {
      filter.$text = { $search: search };
    }

    // Build sort query
    let sort = { createdAt: -1 };
    if (sortBy === 'price_asc') sort = { price: 1 };
    if (sortBy === 'price_desc') sort = { price: -1 };
    if (sortBy === 'popular') sort = { soldCount: -1, viewCount: -1 };
    if (sortBy === 'newest') sort = { createdAt: -1 };

    const skip = (page - 1) * limit;

    const products = await MarketplaceProduct.find(filter)
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color')
      .sort(sort)
      .skip(skip)
      .limit(Number(limit));

    const total = await MarketplaceProduct.countDocuments(filter);

    // Generate signed URLs for all products
    const productsWithSignedUrls = await Promise.all(
      products.map(async (product) => {
        let signedImages = [];
        if (product.images && product.images.length > 0) {
          try {
            signedImages = await generateAccessUrls(product.images, 86400);
          } catch (error) {
            console.error('Error generating signed URLs for product:', product._id, error);
          }
        }
        return {
          ...product.toObject(),
          signedImages,
        };
      })
    );

    res.status(200).json({
      success: true,
      products: productsWithSignedUrls,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch products',
      error: error.message,
    });
  }
};

// Get product by ID
export const getProductById = async (req, res) => {
  try {
    const { productId } = req.params;

    const product = await MarketplaceProduct.findById(productId)
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    // Increment view count
    product.viewCount += 1;
    await product.save();

    // Generate signed URLs for images
    let signedImages = [];
    if (product.images && product.images.length > 0) {
      try {
        signedImages = await generateAccessUrls(product.images, 86400);
      } catch (error) {
        console.error('Error generating signed URLs:', error);
      }
    }

    res.status(200).json({
      success: true,
      product: {
        ...product.toObject(),
        signedImages,
      },
    });
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product',
      error: error.message,
    });
  }
};

// Get products by category
export const getProductsByCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const { page = 1, limit = 20, sortBy } = req.query;

    let sort = { createdAt: -1 };
    if (sortBy === 'price_asc') sort = { price: 1 };
    if (sortBy === 'price_desc') sort = { price: -1 };
    if (sortBy === 'popular') sort = { soldCount: -1, viewCount: -1 };

    const skip = (page - 1) * limit;

    const products = await MarketplaceProduct.find({
      category: categoryId,
      status: { $ne: 'Discontinued' },
    })
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color')
      .sort(sort)
      .skip(skip)
      .limit(Number(limit));

    const total = await MarketplaceProduct.countDocuments({
      category: categoryId,
      status: { $ne: 'Discontinued' },
    });

    res.status(200).json({
      success: true,
      products,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching category products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch category products',
      error: error.message,
    });
  }
};

// Get featured products
export const getFeaturedProducts = async (req, res) => {
  try {
    const { limit = 10 } = req.query;

    const products = await MarketplaceProduct.find({
      isFeatured: true,
      status: 'Available',
    })
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color')
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    res.status(200).json({
      success: true,
      products,
    });
  } catch (error) {
    console.error('Error fetching featured products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch featured products',
      error: error.message,
    });
  }
};

// Search products
export const searchProducts = async (req, res) => {
  try {
    const { q, limit = 20 } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        message: 'Search query is required',
      });
    }

    const products = await MarketplaceProduct.find({
      $text: { $search: q },
      status: { $ne: 'Discontinued' },
    })
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color')
      .limit(Number(limit));

    res.status(200).json({
      success: true,
      products,
    });
  } catch (error) {
    console.error('Error searching products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search products',
      error: error.message,
    });
  }
};

// Update product
export const updateProduct = async (req, res) => {
  try {
    const { productId } = req.params;
    const updates = req.body;

    // Handle new image uploads
    if (req.files && req.files.length > 0) {
      const uploadPromises = req.files.map(file => uploadToS3(file, 'marketplace'));
      const newImages = await Promise.all(uploadPromises);
      updates.images = [...(updates.images || []), ...newImages];
    }

    const product = await MarketplaceProduct.findByIdAndUpdate(
      productId,
      updates,
      { new: true, runValidators: true }
    )
      .populate('vendorId', 'name email phoneNo')
      .populate('category', 'name icon color');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      product,
    });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update product',
      error: error.message,
    });
  }
};

// Delete product (soft delete)
export const deleteProduct = async (req, res) => {
  try {
    const { productId } = req.params;

    const product = await MarketplaceProduct.findByIdAndUpdate(
      productId,
      { status: 'Discontinued' },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Product deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete product',
      error: error.message,
    });
  }
};

// Get vendor's products
export const getVendorProducts = async (req, res) => {
  try {
    const vendorId = req.user?._id || req.params.vendorId;
    const { page = 1, limit = 20 } = req.query;

    const skip = (page - 1) * limit;

    const products = await MarketplaceProduct.find({
      vendorId,
      status: { $ne: 'Discontinued' },
    })
      .populate('category', 'name icon color')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await MarketplaceProduct.countDocuments({
      vendorId,
      status: { $ne: 'Discontinued' },
    });

    res.status(200).json({
      success: true,
      products,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching vendor products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch vendor products',
      error: error.message,
    });
  }
};
