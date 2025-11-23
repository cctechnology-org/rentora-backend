# Marketplace System Documentation

## Overview
A comprehensive marketplace system for the Rentora Nepal app that supports both **New** and **Refurbished** products across multiple categories with category-specific fields.

---

## Backend Structure

### 📁 Models

#### **MarketplaceCategory** (`models/MarketplaceCategory.js`)
- Category management with dynamic field configuration
- Fields: `name`, `slug`, `icon`, `color`, `description`, `categoryFields`, `isActive`
- Virtual field for item count

#### **MarketplaceProduct** (`models/MarketplaceProduct.js`)
- Comprehensive product schema supporting all categories
- **Common Fields:**
  - `productName`, `description`, `price`, `condition`, `stock`, `status`
  - `brand`, `model`, `warranty`, `discount`
  - `images` (array), `tags` (array)
  - `rating`, `reviewCount`, `viewCount`, `soldCount`

- **Category-Specific Fields:**
  - **Electronics:** `specifications` (Map)
  - **Fashion/Clothing:** `sizes`, `colors`, `material`, `gender`
  - **Furniture/Home:** `dimensions`, `weight`
  - **Books:** `author`, `publisher`, `isbn`, `pages`, `language`
  - **Custom:** `customFields` (flexible Map)

- **Conditions:** `New`, `Refurbished`, `Like New`, `Good`, `Fair`
- **Status:** `Available`, `Out of Stock`, `Discontinued`, `Pending`

### 📁 Controllers

#### **categoryController.js** (`marketplaceController/categoryController.js`)
- `createCategory` - Create new category
- `getAllCategories` - Get all active categories with item counts
- `getCategoryById` - Get single category details
- `updateCategory` - Update category information
- `deleteCategory` - Soft delete category (if no products)

#### **productController.js** (`marketplaceController/productController.js`)
- `createProduct` - Upload new product with images (S3)
- `getAllProducts` - Get products with filters (category, price, condition, search)
- `getProductById` - Get single product (increments view count)
- `getProductsByCategory` - Get products by category
- `getFeaturedProducts` - Get featured products
- `searchProducts` - Full-text search
- `updateProduct` - Update product with new images
- `deleteProduct` - Soft delete (set to Discontinued)
- `getVendorProducts` - Get vendor's products

### 📁 Routes (`routers/marketplaceRoutes.js`)

#### Category Routes
```
POST   /api/marketplace/categories          - Create category
GET    /api/marketplace/categories          - Get all categories
GET    /api/marketplace/categories/:id      - Get category by ID
PUT    /api/marketplace/categories/:id      - Update category
DELETE /api/marketplace/categories/:id      - Delete category
```

#### Product Routes
```
POST   /api/marketplace/products                    - Upload product (with images)
GET    /api/marketplace/products                    - Get all products (with filters)
GET    /api/marketplace/products/featured           - Get featured products
GET    /api/marketplace/products/search?q=          - Search products
GET    /api/marketplace/products/:id                - Get product by ID
GET    /api/marketplace/categories/:id/products     - Get category products
PUT    /api/marketplace/products/:id                - Update product
DELETE /api/marketplace/products/:id                - Delete product
```

#### Vendor Routes
```
GET    /api/marketplace/vendor/products             - Get current vendor's products
GET    /api/marketplace/vendor/:vendorId/products   - Get specific vendor's products
```

---

## Frontend Structure

### 📱 Upload Product Form (`app/marketplace/upload-product.tsx`)

#### Features:
- **Image Upload:** Minimum 4 images, maximum 10 images
- **Category Selection:** Visual category picker with icons
- **Dynamic Fields:** Category-specific fields appear based on selection
- **Condition Selection:** New, Refurbished, Like New, Good, Fair
- **Description Points:** Multiple description fields
- **Tags System:** Add custom tags for better searchability

#### Category-Specific Fields:

**Electronics/Gadgets:**
- Specifications (key-value pairs)
- Brand, Model, Warranty

**Fashion/Clothing/Apparel:**
- Gender selection (Male, Female, Unisex, Kids)
- Material input
- Available sizes with stock (XS, S, M, L, XL, XXL, XXXL)
- Available colors with color codes and stock

**Furniture/Home:**
- Dimensions (length, width, height in cm/inch/ft)
- Weight (value in kg/g/lb)

**Books:**
- Author, Publisher, ISBN
- Number of pages, Language

**All Categories:**
- Brand, Model, Warranty
- Discount percentage
- Location (Province, District, Municipality)
- Custom tags

### 📱 Services (`services/marketplaceService.ts`)

#### Methods:
- `getAllProducts(filters?)` - Get products with optional filters
- `getProductById(id)` - Get single product
- `getCategories()` - Get all categories
- `getProductsByCategory(categoryId)` - Get category products
- `getFeaturedProducts()` - Get featured products
- `searchProducts(query)` - Search products
- `uploadProduct(formData)` - Upload new product
- `updateProduct(productId, formData)` - Update product
- `deleteProduct(productId)` - Delete product
- `getVendorProducts(vendorId?)` - Get vendor products
- `addToCart(productId, quantity)` - Add to cart
- `getCartItems()` - Get cart items

---

## Setup Instructions

### 1. Seed Categories
Run the seed script to populate initial categories:
```bash
cd rentoora-backend-rental/rentoora-backend-rental
node scripts/seedMarketplaceCategories.js
```

This creates 12 default categories:
- Electronics
- Fashion & Apparel
- Home & Living
- Sports & Fitness
- Books & Media
- Toys & Games
- Beauty & Health
- Automotive
- Kitchen & Appliances
- Office Supplies
- Pet Supplies
- Musical Instruments

### 2. Environment Variables
Ensure these are set in `.env`:
```
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
S3_BUCKET_NAME=your_bucket_name
MONGODB_URI=your_mongodb_uri
```

### 3. Install Dependencies
Backend:
```bash
npm install multer uuid @aws-sdk/client-s3
```

Frontend:
```bash
npm install expo-image-picker
```

---

## API Usage Examples

### Upload Product
```javascript
const formData = new FormData();
formData.append('productName', 'iPhone 13 Pro');
formData.append('category', categoryId);
formData.append('price', '85000');
formData.append('condition', 'Refurbished');
formData.append('stock', '5');
formData.append('description', JSON.stringify(['128GB Storage', 'Excellent condition']));

// Add images
images.forEach((image, index) => {
  formData.append('images', {
    uri: image.uri,
    name: `image_${index}.jpg`,
    type: 'image/jpeg',
  });
});

// Category-specific (Electronics)
formData.append('specifications', JSON.stringify({
  'RAM': '6GB',
  'Storage': '128GB',
  'Display': '6.1 inch'
}));

const result = await marketplaceService.uploadProduct(formData);
```

### Filter Products
```javascript
const products = await marketplaceService.getAllProducts({
  category: categoryId,
  minPrice: 1000,
  maxPrice: 50000,
  condition: 'New',
  sortBy: 'price_asc'
});
```

### Search Products
```javascript
const results = await marketplaceService.searchProducts('laptop');
```

---

## Image Upload Flow

1. **Frontend:** User selects images via `expo-image-picker`
2. **Frontend:** Images added to FormData with product details
3. **Backend:** Multer receives multipart/form-data
4. **Backend:** Images uploaded to S3 bucket
5. **Backend:** S3 keys stored in product `images` array
6. **Backend:** Product saved to MongoDB
7. **Frontend:** Display images using S3 signed URLs

---

## Product Conditions

- **New:** Brand new, unused products
- **Refurbished:** Professionally restored to working condition
- **Like New:** Gently used, excellent condition
- **Good:** Used with minor wear
- **Fair:** Used with visible wear but functional

---

## Features

✅ **Multi-category Support:** 12+ product categories
✅ **New & Refurbished Products:** Support for both conditions
✅ **Image Upload:** Minimum 4 images with S3 storage
✅ **Category-Specific Fields:** Dynamic fields based on category
✅ **Search & Filter:** Full-text search and advanced filtering
✅ **Vendor Management:** Track products by vendor
✅ **Stock Management:** Automatic status updates based on stock
✅ **Rating & Reviews:** Built-in rating system
✅ **Featured Products:** Highlight special products
✅ **Discount System:** Percentage-based discounts
✅ **Location Tracking:** Optional product location
✅ **Tag System:** Custom tags for better discovery
✅ **View Counter:** Track product popularity

---

## Database Indexes

Products are indexed on:
- `vendorId` - Fast vendor queries
- `category` - Fast category filtering
- `productName, description` - Full-text search
- `price` - Price range queries
- `condition` - Condition filtering
- `status` - Status filtering
- `createdAt` - Sorting by date

---

## Next Steps

1. **Add to marketplace dashboard:** Link upload button to `/marketplace/upload-product`
2. **Implement cart functionality:** Complete cart and checkout flow
3. **Add reviews system:** Allow users to rate and review products
4. **Implement order management:** Track marketplace orders
5. **Add payment integration:** Esewa/Khalti for marketplace
6. **Create vendor dashboard:** Manage products and orders
7. **Add analytics:** Track views, sales, and revenue

---

## Support

For issues or questions, refer to:
- Backend models: `models/MarketplaceProduct.js`, `models/MarketplaceCategory.js`
- Controllers: `marketplaceController/`
- Routes: `routers/marketplaceRoutes.js`
- Frontend: `app/marketplace/upload-product.tsx`
- Service: `services/marketplaceService.ts`
