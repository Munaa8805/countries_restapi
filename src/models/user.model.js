import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { ROLE_VALUES, ROLES } from '../constants/index.js';
import { addressSchema } from './address.schema.js';
import { imageSchema } from './image.schema.js';

// Fields that must never appear in JSON responses.
const SENSITIVE_FIELDS = [
  'password',
  'passwordResetToken',
  'passwordResetExpires',
  'emailVerificationToken',
  'emailVerificationExpires',
  '__v',
];

/** User account schema. */
const userSchema = new mongoose.Schema(
  {
    // Display name.
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    // Login email (unique, stored lowercase).
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email is invalid'],
    },
    // bcrypt hash; excluded from queries unless selected with "+password".
    password: { type: String, required: true, minlength: 8, select: false },
    // Access level, one of ROLES.
    role: { type: String, enum: ROLE_VALUES, default: ROLES.USER, index: true },
    // Profile picture.
    avatar: { type: imageSchema, default: null },
    // Contact phone number; null until the user adds one.
    phone: { type: String, trim: true, maxlength: 30, default: null },
    // Postal address; null until the user adds one.
    address: { type: addressSchema, default: null },
    // Disabled accounts cannot log in.
    isActive: { type: Boolean, default: true },
    // Whether the email address has been confirmed.
    isEmailVerified: { type: Boolean, default: false },
    // Time of the most recent successful login.
    lastLoginAt: { type: Date },
    // Used to invalidate access tokens issued before a password change.
    passwordChangedAt: { type: Date },
    // Hashed password reset token and its expiry.
    passwordResetToken: { type: String, select: false, index: { sparse: true } },
    passwordResetExpires: { type: Date, select: false },
    // Hashed email verification token and its expiry.
    emailVerificationToken: { type: String, select: false, index: { sparse: true } },
    emailVerificationExpires: { type: Date, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      /** Strips sensitive fields and the duplicate `id` virtual from JSON output. */
      transform: (_doc, ret) => {
        for (const field of SENSITIVE_FIELDS) delete ret[field];
        delete ret.id;
        return ret;
      },
    },
  },
);

// Indexes for sorting the user list.
userSchema.index({ name: 1 });
userSchema.index({ createdAt: -1 });

/** Hashes the password whenever it is set or changed, before saving. */
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, config.bcryptSaltRounds);
  if (!this.isNew) {
    // Back-date by 1s so a token issued right after the change is still accepted.
    this.passwordChangedAt = new Date(Date.now() - 1000);
  }
});

/**
 * Checks a plain-text password against the stored hash.
 * Requires the document to have been loaded with "+password".
 * @param {string} candidate - Password to check.
 * @returns {Promise<boolean>}
 */
userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

/**
 * True when the password changed after the given JWT `iat` (seconds).
 * @param {number} jwtIssuedAt - Token issue time in seconds since epoch.
 * @returns {boolean}
 */
userSchema.methods.changedPasswordAfter = function changedPasswordAfter(jwtIssuedAt) {
  if (!this.passwordChangedAt) return false;
  return Math.floor(this.passwordChangedAt.getTime() / 1000) > jwtIssuedAt;
};

/** Mongoose model for the `users` collection. */
export const User = mongoose.model('User', userSchema);
