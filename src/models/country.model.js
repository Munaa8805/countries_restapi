import mongoose from 'mongoose';
import { CONTINENTS, REGIONS } from '../constants/index.js';
import { imageSchema } from './image.schema.js';

/** A currency used by a country, e.g. { code: 'MNT', name: 'Mongolian tögrög', symbol: '₮' }. */
const currencySchema = new mongoose.Schema(
  {
    // ISO 4217 three-letter currency code.
    code: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
    // Currency name.
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // Display symbol.
    symbol: { type: String, trim: true, maxlength: 10 },
  },
  { _id: false },
);

/** The country's name in one of its native languages. */
const nativeNameSchema = new mongoose.Schema(
  {
    // ISO 639 language code (2-3 letters).
    language: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z]{2,3}$/ },
    // Official name in that language.
    official: { type: String, trim: true, maxlength: 200 },
    // Common name in that language.
    common: { type: String, trim: true, maxlength: 200 },
  },
  { _id: false },
);

/** A notable place to visit, e.g. { name: 'Gobi Desert', description: '...' }. */
const touristDestinationSchema = new mongoose.Schema(
  {
    // Name of the place.
    name: { type: String, required: true, trim: true, maxlength: 150 },
    // Short description for visitors.
    description: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false },
);

/**
 * Flag image. Either an external URL (png + svg, e.g. from flagcdn.com) or an
 * uploaded image, which also has a publicId so it can be deleted from storage.
 */
const flagSchema = new mongoose.Schema(
  {
    // PNG (or uploaded image) URL.
    url: { type: String, required: true, trim: true },
    // Optional SVG URL.
    svg: { type: String, trim: true },
    // Alt text describing the flag.
    alt: { type: String, trim: true, maxlength: 1000 },
    // Storage id; present only for uploaded flags.
    publicId: { type: String },
  },
  { _id: false },
);

/** Main country document schema. */
const countrySchema = new mongoose.Schema(
  {
    // Common English name (unique).
    name: { type: String, required: true, trim: true, unique: true, minlength: 2, maxlength: 100 },
    // Full official name.
    officialName: { type: String, trim: true, maxlength: 200 },
    // ISO 3166-1 alpha-2 code (unique), e.g. "MN".
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z]{2}$/, 'code must be an ISO 3166-1 alpha-2 code'],
    },
    // ISO 3166-1 alpha-3 code (unique when present), e.g. "MNG".
    code3: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z]{3}$/, 'code3 must be an ISO 3166-1 alpha-3 code'],
    },
    // Capital city (comma-separated if there are several).
    capital: { type: String, trim: true, maxlength: 100 },
    // World region, one of REGIONS.
    region: { type: String, required: true, enum: REGIONS },
    // Continents the country lies on.
    continents: [{ type: String, enum: CONTINENTS }],
    // Sub-region, e.g. "Eastern Asia".
    subregion: { type: String, trim: true, maxlength: 100 },
    // Number of inhabitants.
    population: { type: Number, min: 0, default: 0 },
    // Area in km².
    area: { type: Number, min: 0 },
    // Spoken language names.
    languages: [{ type: String, trim: true, maxlength: 60 }],
    // Currencies in use.
    currencies: [currencySchema],
    // International dialling code, e.g. "+976".
    callingCode: { type: String, trim: true, match: /^\+\d{1,4}$/ },
    // Time zones, e.g. "UTC+08:00".
    timezones: [{ type: String, trim: true, maxlength: 20 }],
    // Alpha-3 codes of neighbouring countries.
    borders: [{ type: String, uppercase: true, trim: true, match: /^[A-Z]{3}$/ }],
    // Names in native languages.
    nativeNames: [nativeNameSchema],
    /** Numeric value per year, e.g. { "2024": 23586 }. */
    yearlyData: { type: Map, of: { type: Number, min: 0 } },
    // Notable places to visit.
    touristDestinations: [touristDestinationSchema],
    // Whether the country is sovereign.
    isIndependent: { type: Boolean, default: true },
    // Flag image.
    flag: { type: flagSchema, default: null },
    // Gallery images.
    images: { type: [imageSchema], default: [] },
    // User who created / last updated the record.
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: {
      /** Removes the internal version key from JSON output. */
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Indexes supporting the list endpoint's filters and sorts.
countrySchema.index({ region: 1, population: -1 });
countrySchema.index({ population: -1 });
countrySchema.index({ area: -1 });
countrySchema.index({ capital: 1 });
countrySchema.index({ languages: 1 });
countrySchema.index({ 'currencies.code': 1 });
countrySchema.index({ continents: 1 });
countrySchema.index({ borders: 1 });

/** Mongoose model for the `countries` collection. */
export const Country = mongoose.model('Country', countrySchema);
