import mongoose from 'mongoose';

/** A product a user has marked with the heart button. */
const favoriteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  },
  { timestamps: true, versionKey: false },
);

// A product can be a favorite only once per user.
favoriteSchema.index({ user: 1, product: 1 }, { unique: true });

/** Mongoose model for the `favorites` collection. */
export const Favorite = mongoose.model('Favorite', favoriteSchema);
