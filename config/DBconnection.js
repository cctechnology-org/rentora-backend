import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGOURL, {
      serverSelectionTimeoutMS: 50000, // Increase timeout for connection
      socketTimeoutMS: 45000,
    });
    console.log('Mongoose DB Connected Successfully');
  } catch (error) {
    console.error('Error connecting to MongoDB:', error.message);
    setTimeout(connectDB, 50000); // Retry after 5 seconds
  }
};

export default connectDB;
