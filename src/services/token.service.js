import { RefreshToken } from '../models/refreshToken.model.js';
import { ApiError } from '../utils/ApiError.js';
import { hashToken } from '../utils/crypto.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/generateToken.js';

/**
 * Saves a hash of an issued refresh token along with client details.
 * @param {{_id: any}} user - Token owner.
 * @param {{token: string, family: string, expiresAt: Date}} issued - Output of generateRefreshToken.
 * @param {{ip?: string, userAgent?: string}} context
 */
async function persistRefreshToken(user, issued, context) {
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(issued.token),
    family: issued.family,
    expiresAt: issued.expiresAt,
    createdByIp: context.ip,
    userAgent: context.userAgent?.slice(0, 512),
  });
}

/**
 * Issues a fresh access + refresh token pair (new token family) for a login.
 * @param {object} user
 * @param {{ip?: string, userAgent?: string}} [context]
 * @returns {Promise<{accessToken: string, refreshToken: string, refreshTokenExpiresAt: Date}>}
 */
export async function issueTokenPair(user, context = {}) {
  // New refresh token starting a new family.
  const refresh = generateRefreshToken(user);
  await persistRefreshToken(user, refresh, context);
  return {
    accessToken: generateAccessToken(user),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
  };
}

/**
 * Rotates a refresh token: the presented token is revoked and replaced.
 * If a token that was already revoked is presented again, it was probably stolen,
 * so the entire token family is revoked and the caller must log in again.
 * `loadUser(id)` loads the token's owner; returns { user, tokens }.
 * @param {string} rawToken - Refresh token from the client.
 * @param {(id: any) => Promise<object|null>} loadUser
 * @param {{ip?: string, userAgent?: string}} [context]
 * @returns {Promise<{user: object, tokens: object}>}
 */
export async function rotateRefreshToken(rawToken, loadUser, context = {}) {
  // Verified JWT claims (sub, family, exp...).
  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  // Database record for this token, if it was issued by us.
  const stored = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) });

  // Unknown or already-revoked token: treat as reuse and revoke the whole family.
  if (!stored || stored.revokedAt) {
    await RefreshToken.updateMany({ family: payload.family, revokedAt: null }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Refresh token has been revoked. Please log in again');
  }

  // Token owner, rejected if deleted or disabled.
  const user = await loadUser(stored.user);
  if (!user || !user.isActive) {
    await revokeTokenFamily(stored.family);
    throw ApiError.unauthorized('User no longer exists or is disabled');
  }

  // Replacement refresh token in the same family.
  const next = generateRefreshToken(user, stored.family);
  // Revoke atomically so two concurrent refreshes with the same token cannot both succeed.
  const revoked = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { revokedAt: new Date(), replacedByHash: hashToken(next.token) },
  );
  if (!revoked) {
    await revokeTokenFamily(stored.family);
    throw ApiError.unauthorized('Refresh token has been revoked. Please log in again');
  }
  await persistRefreshToken(user, next, context);

  return {
    user,
    tokens: {
      accessToken: generateAccessToken(user),
      refreshToken: next.token,
      refreshTokenExpiresAt: next.expiresAt,
    },
  };
}

/**
 * Revokes a single refresh token (used on logout). No-op when no token is given.
 * @param {string|undefined} rawToken
 */
export async function revokeRefreshToken(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne({ tokenHash: hashToken(rawToken), revokedAt: null }, { revokedAt: new Date() });
}

/**
 * Revokes every active token descended from the same login.
 * @param {string} family - Token family id.
 */
export async function revokeTokenFamily(family) {
  await RefreshToken.updateMany({ family, revokedAt: null }, { revokedAt: new Date() });
}

/**
 * Revokes all of a user's active refresh tokens (signs out every session).
 * @param {any} userId
 */
export async function revokeAllUserTokens(userId) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}
