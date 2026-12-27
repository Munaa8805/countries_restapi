import mongoose from 'mongoose';
import { MAX_CART_QUANTITY } from '../constants/index.js';

/** A product and how many of it. Prices are read live from the product. */
const cartItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1, max: MAX_CART_QUANTITY },
  },
  { _id: false },
);

/** A user's shopping cart (one per user). */
const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: { type: [cartItemSchema], default: [] },
  },
  // Simultaneous changes fail with a VersionError (409) instead of overwriting each other.
  { timestamps: true, optimisticConcurrency: true },
);

/** Mongoose model for the `carts` collection. */
export const Cart = mongoose.model('Cart', cartSchema);
