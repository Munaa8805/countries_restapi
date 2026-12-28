import mongoose from 'mongoose';
import { STORE_CURRENCY } from '../constants/index.js';
import { imageSchema } from './image.schema.js';

/** One row of the specifications table, e.g. { label: 'Weight', value: '254 g' }. */
const specificationSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    value: { type: String, required: true, trim: true, maxlength: 200 },
  },
  { _id: false },
);

/** An electronics product sold in the store. */
const productSchema = new mongoose.Schema(
  {
    // Display name.
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    // Stock keeping unit (unique), e.g. "AUD-PULSE-ANC".
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9-]{3,40}$/ },
    // Manufacturer or brand name.
    brand: { type: String, trim: true, maxlength: 80 },
    // Name of a Category; checked by the product service.
    category: { type: String, required: true, trim: true, maxlength: 50 },
    // Id of the same Category.
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true },
    // Overview text on the product page.
    description: { type: String, trim: true, maxlength: 5000 },
    // Current selling price.
    price: { type: Number, required: true, min: 0 },
    // Previous price, shown struck through. Null when not on sale.
    compareAtPrice: { type: Number, min: 0, default: null },
    // Units available to sell.
    stock: { type: Number, min: 0, default: 0 },
    // Whether orders leave the warehouse the same day.
    shipsToday: { type: Boolean, default: false },
    // Specifications table.
    specifications: { type: [specificationSchema], default: [] },
    // Gallery images; the first one is the main image.
    images: { type: [imageSchema], default: [] },
    // Review summary, recalculated whenever a review is added or removed.
    ratingAverage: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      /** Removes the version key and the duplicate `id` virtual from JSON output. */
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.id;
        return ret;
      },
    },
  },
);

/** Currency of `price` and `compareAtPrice`. */
productSchema.virtual('currency').get(() => STORE_CURRENCY);

/** Whether at least one unit is available (undefined when stock was not selected). */
productSchema.virtual('inStock').get(function inStock() {
  return this.stock === undefined ? undefined : this.stock > 0;
});

/** Whole-number discount from compareAtPrice to price (0 when not on sale). */
productSchema.virtual('discountPercent').get(function discountPercent() {
  if (this.price === undefined || this.compareAtPrice === undefined) return undefined;
  if (!this.compareAtPrice) return 0;
  return Math.round((1 - this.price / this.compareAtPrice) * 100);
});

/** A struck-through price only makes sense when it is higher than the current price. */
productSchema.pre('validate', function checkCompareAtPrice() {
  if (this.compareAtPrice != null && this.compareAtPrice <= this.price) {
    this.invalidate('compareAtPrice', 'compareAtPrice must be greater than price');
  }
});

// Indexes supporting the list endpoint's filters and sorts.
productSchema.index({ category: 1, price: 1 });
productSchema.index({ price: 1 });
productSchema.index({ ratingAverage: -1 });
productSchema.index({ createdAt: -1 });

/** Mongoose model for the `products` collection. */
export const Product = mongoose.model('Product', productSchema);
