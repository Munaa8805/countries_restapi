import mongoose from 'mongoose';

/** Reusable sub-document for a stored image (Cloudinary or local). */
export const imageSchema = new mongoose.Schema(
  {
    // Public URL of the image.
    url: { type: String, required: true },
    // Storage identifier used to delete the image later.
    publicId: { type: String, required: true },
  },
  { _id: true, timestamps: false },
);
