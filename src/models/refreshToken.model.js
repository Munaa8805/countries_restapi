import mongoose from 'mongoose';

/**
 * Stores a hash of each issued refresh token. Rotation revokes the old token and
 * links it to its replacement; presenting a revoked token revokes the whole family.
 */
const refreshTokenSchema = new mongoose.Schema(
  {
    // Owner of the token.
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // SHA-256 hash of the raw token (the raw token is never stored).
    tokenHash: { type: String, required: true, unique: true },
    // Id shared by all tokens descended from one login.
    family: { type: String, required: true, index: true },
    // When the token stops being valid.
    expiresAt: { type: Date, required: true },
    // When the token was revoked (null while active).
    revokedAt: { type: Date, default: null },
    // Hash of the token that replaced this one on rotation.
    replacedByHash: { type: String, default: null },
    // Client IP and user agent at issue time, for auditing.
    createdByIp: { type: String },
    userAgent: { type: String, maxlength: 512 },
  },
  { timestamps: true },
);

// MongoDB removes expired tokens automatically.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/** True when the token is neither revoked nor expired. */
refreshTokenSchema.virtual('isActive').get(function isActive() {
  return !this.revokedAt && this.expiresAt > new Date();
});

/** Mongoose model for the `refreshtokens` collection. */
export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
