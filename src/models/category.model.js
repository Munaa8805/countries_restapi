import mongoose from 'mongoose';

/** A product category. Products refer to it by name. */
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
    description: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true, versionKey: false },
);

// Names are unique ignoring case, so "Audio" and "audio" cannot both exist.
categorySchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

/** Mongoose model for the `categories` collection. */
export const Category = mongoose.model('Category', categorySchema);
