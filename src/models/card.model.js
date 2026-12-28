import mongoose from 'mongoose';
import { CARD_BRANDS } from '../constants/index.js';

/**
 * A user's saved card, for display only. The full card number and the CVV must
 * never be added here: storing them breaks card industry (PCI DSS) rules.
 */
const cardSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cardholderName: { type: String, required: true, trim: true, maxlength: 80 },
    brand: { type: String, enum: CARD_BRANDS, required: true },
    // Last 4 digits, kept as text so leading zeros survive.
    last4: { type: String, required: true, match: /^\d{4}$/ },
    // Expiry date; the card works until the end of this month.
    expMonth: { type: Number, required: true, min: 1, max: 12 },
    expYear: { type: Number, required: true, min: 2000 },
    // The card to pre-select at checkout.
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false, id: false, toJSON: { virtuals: true } },
);

/** True once the card's expiry month has ended (UTC). */
cardSchema.virtual('isExpired').get(function isExpired() {
  // Date.UTC months start at 0, so expMonth is the month after the expiry month.
  return Date.now() >= Date.UTC(this.expYear, this.expMonth, 1);
});

// The same card can be saved only once per user.
cardSchema.index({ user: 1, brand: 1, last4: 1, expMonth: 1, expYear: 1 }, { unique: true });
// At most one default card per user.
cardSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { isDefault: true } });

/** Mongoose model for the `cards` collection. */
export const Card = mongoose.model('Card', cardSchema);
