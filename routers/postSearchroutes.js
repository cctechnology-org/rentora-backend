import express from 'express';
import { searchRentalPosts } from '../controllers/searchingController/SearchPostController.js'; 

const searchrouter = express.Router();

// Define the search route
searchrouter.get('/search', searchRentalPosts);

export default searchrouter;
