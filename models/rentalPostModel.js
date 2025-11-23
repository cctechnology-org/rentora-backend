import mongoose from 'mongoose';

const rentalPostSchema = new mongoose.Schema({
  clientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  category: { type: String, enum: ['For Rent', 'For Sell'], required: true },
  postType: { type: String, required: true },
  propertyName: { type: String, required: true },
  description: [{ type: String }], // Array of descriptions
  price: { type: Number, required: true },
  address: {
    province: { type: String, required: true },
    district: { type: String, required: true },
    municipality: { type: String, required: true },
    landmark: { type: String },
  },
  images: [{ type: String }],
  // Additional details
  bedrooms: { type: Number },
  maxPersons: { type: Number },
  area: { type: Number }, // in sq.ft
  // Facilities
  isCommonBathroom: { type: Boolean },
  hasKitchen: { type: Boolean },
  hasParking: { type: Boolean },
  hasWater: { type: Boolean },
  status: {
    type: String,
    enum: ['Booked', 'Not Booked'],
    default: 'Not Booked',
  },
  verified: {
    type: Boolean,
    default: false,
  },
  // Statistics
  viewsCount: {
    type: Number,
    default: 0,
  },
  likesCount: {
    type: Number,
    default: 0,
  },
  averageRating: {
    type: Number,
    default: 0,
  },
  reviewsCount: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

const RentalPost = mongoose.model('RentalPost', rentalPostSchema);

export default RentalPost;
