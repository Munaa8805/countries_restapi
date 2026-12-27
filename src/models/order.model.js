import mongoose from 'mongoose';
import { ORDER_STATUS, ORDER_STATUS_VALUES, STORE_CURRENCY } from '../constants/index.js';

/** Copy of a product as it was when ordered, so later edits do not change the order. */
const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    image: { type: String },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

/** Where to deliver the order. */
const addressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    line1: { type: String, required: true, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, trim: true, maxlength: 20 },
    // ISO 3166-1 alpha-2 country code, matching Country.code.
    country: { type: String, required: true, uppercase: true, match: /^[A-Z]{2}$/ },
  },
  { _id: false },
);

/** A placed order. */
const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: { type: addressSchema, required: true },
    // Sum of all line totals.
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, default: STORE_CURRENCY },
    status: { type: String, enum: ORDER_STATUS_VALUES, default: ORDER_STATUS.PENDING },
  },
  { timestamps: true, versionKey: false },
);

// Indexes for a customer's order history and the staff list.
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

/** Mongoose model for the `orders` collection. */
export const Order = mongoose.model('Order', orderSchema);
