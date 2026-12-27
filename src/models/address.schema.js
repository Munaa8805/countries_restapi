import mongoose from 'mongoose';

/** Reusable sub-document for a postal address. */
export const addressSchema = new mongoose.Schema(
  {
    // Street name and number.
    streetAddress: { type: String, required: true, trim: true, maxlength: 200 },
    // Apartment, suite or unit.
    aptSuite: { type: String, trim: true, maxlength: 50 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    // State, province or region; optional because not every country has them.
    state: { type: String, trim: true, maxlength: 100 },
    // Postal code, kept as text so leading zeros survive.
    zipCode: { type: String, trim: true, maxlength: 20 },
    // ISO 3166-1 alpha-2 country code, matching Country.code.
    country: { type: String, required: true, trim: true, uppercase: true, match: /^[A-Z]{2}$/ },
  },
  { _id: false },
);
