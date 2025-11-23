import mongoose from 'mongoose';
import MarketplaceCategory from '../models/MarketplaceCategory.js';
import dotenv from 'dotenv';

dotenv.config();

const categories = [
  {
    name: 'Electronics',
    slug: 'electronics',
    icon: 'laptop',
    color: '#4A90E2',
    description: 'Smartphones, laptops, tablets, and electronic gadgets',
    categoryFields: {
      specifications: { type: 'object', required: false },
      brand: { type: 'string', required: true },
      model: { type: 'string', required: false },
      warranty: { type: 'string', required: false },
    },
  },
  {
    name: 'Fashion & Apparel',
    slug: 'fashion-apparel',
    icon: 'tshirt-crew',
    color: '#E91E63',
    description: 'Clothing, shoes, and fashion accessories',
    categoryFields: {
      sizes: { type: 'array', required: true },
      colors: { type: 'array', required: true },
      material: { type: 'string', required: false },
      gender: { type: 'string', required: true },
    },
  },
  {
    name: 'Home & Living',
    slug: 'home-living',
    icon: 'home-variant',
    color: '#4CAF50',
    description: 'Furniture, home decor, and household items',
    categoryFields: {
      dimensions: { type: 'object', required: false },
      weight: { type: 'object', required: false },
      material: { type: 'string', required: false },
    },
  },
  {
    name: 'Sports & Fitness',
    slug: 'sports-fitness',
    icon: 'basketball',
    color: '#FF9800',
    description: 'Sports equipment, fitness gear, and outdoor items',
    categoryFields: {
      brand: { type: 'string', required: false },
      size: { type: 'string', required: false },
    },
  },
  {
    name: 'Books & Media',
    slug: 'books-media',
    icon: 'book-open-page-variant',
    color: '#9C27B0',
    description: 'Books, magazines, CDs, DVDs, and educational materials',
    categoryFields: {
      author: { type: 'string', required: false },
      publisher: { type: 'string', required: false },
      isbn: { type: 'string', required: false },
      pages: { type: 'number', required: false },
      language: { type: 'string', required: false },
    },
  },
  {
    name: 'Toys & Games',
    slug: 'toys-games',
    icon: 'toy-brick',
    color: '#F44336',
    description: 'Toys, games, and entertainment items for all ages',
    categoryFields: {
      ageRange: { type: 'string', required: false },
      brand: { type: 'string', required: false },
    },
  },
  {
    name: 'Beauty & Health',
    slug: 'beauty-health',
    icon: 'spa',
    color: '#00BCD4',
    description: 'Beauty products, health supplements, and wellness items',
    categoryFields: {
      brand: { type: 'string', required: false },
      expiryDate: { type: 'date', required: false },
    },
  },
  {
    name: 'Automotive',
    slug: 'automotive',
    icon: 'car',
    color: '#607D8B',
    description: 'Car parts, accessories, and automotive products',
    categoryFields: {
      brand: { type: 'string', required: false },
      model: { type: 'string', required: false },
      compatibility: { type: 'string', required: false },
    },
  },
  {
    name: 'Kitchen & Appliances',
    slug: 'kitchen-appliances',
    icon: 'fridge',
    color: '#795548',
    description: 'Kitchen appliances, cookware, and dining items',
    categoryFields: {
      brand: { type: 'string', required: false },
      warranty: { type: 'string', required: false },
      capacity: { type: 'string', required: false },
    },
  },
  {
    name: 'Office Supplies',
    slug: 'office-supplies',
    icon: 'briefcase',
    color: '#3F51B5',
    description: 'Office furniture, stationery, and business equipment',
    categoryFields: {
      brand: { type: 'string', required: false },
      dimensions: { type: 'object', required: false },
    },
  },
  {
    name: 'Pet Supplies',
    slug: 'pet-supplies',
    icon: 'paw',
    color: '#FF5722',
    description: 'Pet food, accessories, and care products',
    categoryFields: {
      petType: { type: 'string', required: false },
      brand: { type: 'string', required: false },
    },
  },
  {
    name: 'Musical Instruments',
    slug: 'musical-instruments',
    icon: 'guitar-acoustic',
    color: '#673AB7',
    description: 'Musical instruments and audio equipment',
    categoryFields: {
      brand: { type: 'string', required: false },
      instrumentType: { type: 'string', required: false },
    },
  },
];

async function seedCategories() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/rentoora');
    console.log('Connected to MongoDB');

    // Clear existing categories
    await MarketplaceCategory.deleteMany({});
    console.log('Cleared existing categories');

    // Insert new categories
    const result = await MarketplaceCategory.insertMany(categories);
    console.log(`Successfully seeded ${result.length} categories`);

    // Display created categories
    result.forEach((cat) => {
      console.log(`✓ ${cat.name} (${cat.slug})`);
    });

    process.exit(0);
  } catch (error) {
    console.error('Error seeding categories:', error);
    process.exit(1);
  }
}

seedCategories();
