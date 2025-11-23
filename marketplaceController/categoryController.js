import MarketplaceCategory from '../models/MarketplaceCategory.js';
import MarketplaceProduct from '../models/MarketplaceProduct.js';

// Create a new category
export const createCategory = async (req, res) => {
  try {
    const { name, icon, color, description, categoryFields } = req.body;

    // Create slug from name
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, '');

    const category = new MarketplaceCategory({
      name,
      slug,
      icon,
      color,
      description,
      categoryFields,
    });

    await category.save();

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      category,
    });
  } catch (error) {
    console.error('Error creating category:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create category',
      error: error.message,
    });
  }
};

// Get all categories
export const getAllCategories = async (req, res) => {
  try {
    const categories = await MarketplaceCategory.find({ isActive: true });

    // Get item count for each category
    const categoriesWithCount = await Promise.all(
      categories.map(async (category) => {
        const itemCount = await MarketplaceProduct.countDocuments({
          category: category._id,
          status: { $ne: 'Discontinued' },
        });
        return {
          ...category.toObject(),
          itemCount,
        };
      })
    );

    res.status(200).json({
      success: true,
      categories: categoriesWithCount,
    });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch categories',
      error: error.message,
    });
  }
};

// Get category by ID
export const getCategoryById = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const category = await MarketplaceCategory.findById(categoryId);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const itemCount = await MarketplaceProduct.countDocuments({
      category: category._id,
      status: { $ne: 'Discontinued' },
    });

    res.status(200).json({
      success: true,
      category: {
        ...category.toObject(),
        itemCount,
      },
    });
  } catch (error) {
    console.error('Error fetching category:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch category',
      error: error.message,
    });
  }
};

// Update category
export const updateCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;
    const updates = req.body;

    // Update slug if name is changed
    if (updates.name) {
      updates.slug = updates.name.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, '');
    }

    const category = await MarketplaceCategory.findByIdAndUpdate(
      categoryId,
      updates,
      { new: true, runValidators: true }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      category,
    });
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update category',
      error: error.message,
    });
  }
};

// Delete category (soft delete)
export const deleteCategory = async (req, res) => {
  try {
    const { categoryId } = req.params;

    // Check if category has products
    const productCount = await MarketplaceProduct.countDocuments({
      category: categoryId,
    });

    if (productCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete category with existing products',
        productCount,
      });
    }

    const category = await MarketplaceCategory.findByIdAndUpdate(
      categoryId,
      { isActive: false },
      { new: true }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete category',
      error: error.message,
    });
  }
};
