import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { generateRandomToken, hashToken } from '../utils/crypto.js';
import { sendPasswordResetEmail, sendVerificationEmail } from './email.service.js';
import { removeImage, uploadImage } from './storage/index.js';
import { issueTokenPair, revokeAllUserTokens, revokeRefreshToken, rotateRefreshToken } from './token.service.js';

// Compared against when the email is unknown, so response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

/** Server-built operator; marked trusted so the global sanitizeFilter keeps it. */
const notExpired = () => mongoose.trusted({ $gt: new Date() });

/**
 * Sets a new email verification token (hashed) and expiry on the user (not saved).
 * @param {object} user - User document.
 * @returns {string} The raw token to put in the email link.
 */
function createEmailVerification(user) {
  // Raw token sent to the user; only its hash is stored.
  const token = generateRandomToken();
  user.emailVerificationToken = hashToken(token);
  user.emailVerificationExpires = new Date(Date.now() + config.auth.emailVerificationExpiresMs);
  return token;
}

/**
 * Creates an account and sends a verification email.
 * @param {{name: string, email: string, password: string}} data
 * @param {{ip?: string, userAgent?: string}} context - Client details for the refresh token.
 * @returns {Promise<{user: object, tokens: object|null}>} tokens is null when verification is required.
 */
export async function register({ name, email, password }, context) {
  if (await User.exists({ email })) throw ApiError.conflict('Email is already registered', [{ field: 'email', message: 'Email is already registered' }]);

  // New user (password is hashed by the model's pre-save hook).
  const user = new User({ name, email, password });
  // Raw verification token for the email link.
  const verificationToken = createEmailVerification(user);
  await user.save();
  await sendVerificationEmail(user, verificationToken);

  // When verification is required, the user must verify before receiving tokens.
  const tokens = config.auth.requireEmailVerification ? null : await issueTokenPair(user, context);
  return { user, tokens };
}

/**
 * Checks credentials and issues a new token pair.
 * @param {{email: string, password: string}} credentials
 * @param {{ip?: string, userAgent?: string}} context
 * @returns {Promise<{user: object, tokens: object}>}
 */
export async function login({ email, password }, context) {
  // Matching user including the password hash, or null.
  const user = await User.findOne({ email }).select('+password');
  // Always run bcrypt, even for unknown emails, to keep timing constant.
  const passwordMatches = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);

  if (!user || !passwordMatches) throw ApiError.unauthorized('Invalid email or password');
  if (!user.isActive) throw ApiError.forbidden('This account has been disabled');
  if (config.auth.requireEmailVerification && !user.isEmailVerified) {
    throw ApiError.forbidden('Please verify your email address before logging in');
  }

  user.lastLoginAt = new Date();
  await user.save({ validateModifiedOnly: true });

  // Fresh access + refresh tokens for this session.
  const tokens = await issueTokenPair(user, context);
  return { user, tokens };
}

/**
 * Revokes the given refresh token (no-op if missing).
 * @param {string|undefined} refreshToken
 */
export const logout = (refreshToken) => revokeRefreshToken(refreshToken);

/**
 * Exchanges a refresh token for a new token pair.
 * @param {string|undefined} refreshToken
 * @param {{ip?: string, userAgent?: string}} context
 * @returns {Promise<{user: object, tokens: object}>}
 */
export async function refresh(refreshToken, context) {
  if (!refreshToken) throw ApiError.unauthorized('Refresh token is missing');
  return rotateRefreshToken(refreshToken, (id) => User.findById(id), context);
}

/**
 * Always resolves, whether or not the email exists, to avoid account enumeration.
 * @param {string} email
 */
export async function forgotPassword(email) {
  // Active account for that email, if any.
  const user = await User.findOne({ email, isActive: true });
  if (!user) return;

  // Raw reset token sent by email; only its hash is stored.
  const token = generateRandomToken();
  user.passwordResetToken = hashToken(token);
  user.passwordResetExpires = new Date(Date.now() + config.auth.passwordResetExpiresMs);
  await user.save({ validateModifiedOnly: true });
  await sendPasswordResetEmail(user, token);
}

/**
 * Sets a new password from a valid reset token and revokes all sessions.
 * @param {{token: string, password: string}} data
 */
export async function resetPassword({ token, password }) {
  // User whose unexpired reset token matches.
  const user = await User.findOne({
    passwordResetToken: hashToken(token),
    passwordResetExpires: notExpired(),
  }).select('+passwordResetToken +passwordResetExpires');

  if (!user) throw ApiError.badRequest('Password reset token is invalid or has expired');

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();
  await revokeAllUserTokens(user._id);
}

/**
 * Marks the email as verified using the emailed token.
 * @param {string} token - Raw verification token.
 * @returns {Promise<object>} The updated user.
 */
export async function verifyEmail(token) {
  // User whose unexpired verification token matches.
  const user = await User.findOne({
    emailVerificationToken: hashToken(token),
    emailVerificationExpires: notExpired(),
  }).select('+emailVerificationToken +emailVerificationExpires');

  if (!user) throw ApiError.badRequest('Verification token is invalid or has expired');

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateModifiedOnly: true });
  return user;
}

/**
 * Always resolves, to avoid revealing which emails are registered.
 * @param {string} email
 */
export async function resendVerification(email) {
  // Account for that email, if any.
  const user = await User.findOne({ email });
  if (!user || user.isEmailVerified) return;
  // New raw verification token.
  const token = createEmailVerification(user);
  await user.save({ validateModifiedOnly: true });
  await sendVerificationEmail(user, token);
}

/**
 * Applies profile updates to the logged-in user.
 * @param {object} user - User document.
 * @param {object} updates - Validated fields to change.
 * @returns {Promise<object>} The saved user.
 */
export async function updateProfile(user, updates) {
  user.set(updates);
  await user.save();
  return user;
}

/**
 * Uploads the new avatar first, then removes the old one only after the user is saved.
 * @param {object} user - User document.
 * @param {Express.Multer.File} file - Uploaded image.
 * @returns {Promise<object>} The saved user.
 */
export async function updateAvatar(user, file) {
  // Newly stored image { url, publicId }.
  const uploaded = await uploadImage(file, `avatars/${user._id}`);
  // Old avatar, deleted once the new one is saved.
  const previous = user.avatar;
  try {
    user.avatar = uploaded;
    await user.save({ validateModifiedOnly: true });
  } catch (error) {
    await removeImage(uploaded);
    throw error;
  }
  if (previous) await removeImage(previous);
  return user;
}

/**
 * Changes the password, signs out every session, and returns a fresh token pair for this one.
 * @param {string} userId
 * @param {{currentPassword: string, newPassword: string}} data
 * @param {{ip?: string, userAgent?: string}} context
 * @returns {Promise<object>} New token pair.
 */
export async function changePassword(userId, { currentPassword, newPassword }, context) {
  // User including the password hash.
  const user = await User.findById(userId).select('+password');
  if (!user) throw ApiError.notFound('User not found');
  if (!(await user.comparePassword(currentPassword))) {
    throw ApiError.unauthorized('Current password is incorrect');
  }

  user.password = newPassword;
  await user.save();
  await revokeAllUserTokens(user._id);
  return issueTokenPair(user, context);
}
