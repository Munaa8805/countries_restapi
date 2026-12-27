import mongoose from 'mongoose';

/** A user's rating of a product. */
const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Whole stars, 1 to 5.
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true, versionKey: false },
);

// One review per user and product.
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
reviewSchema.index({ product: 1, createdAt: -1 });

/** Mongoose model for the `reviews` collection. */
export const Review = mongoose.model('Review', reviewSchema);
