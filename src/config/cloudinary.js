import { v2 as cloudinary } from 'cloudinary';
import { config } from './environment.js';

// Configure the Cloudinary SDK only when all credentials are present.
if (config.cloudinary.enabled) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
}

// Shared, pre-configured Cloudinary v2 client.
export { cloudinary };
