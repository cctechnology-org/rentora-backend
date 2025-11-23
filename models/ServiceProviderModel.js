import mongoose from 'mongoose';

const serviceProviderSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true
  },
  phoneNo: {
    type: String,
    required: true
  },
  address: {
    type: String,
    required: true
  },
  serviceType: {
    type: String,
    required: true
  },
  experience: {
    type: Number,
    required: true
  },
  workingHours: {
    from: { type: String, required: true },
    to: { type: String, required: true }
  },
  hourlyRate: {
    type: Number,
    required: true
  },
  certificate: {
    key: { type: String},
    url: { type: String}
  },
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'Modification Required'],
    default: 'Pending'
  },
  verified: {
    type: Boolean,
    default: false
  },
  reasonToModify: {
    type: String,
    default: null
  },
  availability: {
    type: String,
    enum: ['Online', 'Offline'],
    default: 'Offline'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

const ServiceProvider = mongoose.model('ServiceProvider', serviceProviderSchema);
export default ServiceProvider;