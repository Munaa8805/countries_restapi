import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment.js';

// `iss` claim written to and required on every JWT this API issues.
const ISSUER = 'country-restapi';

/**
 * Signs a short-lived access token whose subject is the user id.
 * @param {{_id: any, role: string}} user - The authenticated user.
 * @returns {string} Signed JWT.
 */
export function generateAccessToken(user) {
  return jwt.sign({ role: user.role }, config.jwt.accessSecret, {
    subject: String(user._id),
    expiresIn: config.jwt.accessExpiresIn,
    issuer: ISSUER,
  });
}

/**
 * Refresh tokens carry a family id so that reuse of a rotated token
 * can revoke every token descended from the same login.
 * @param {{_id: any}} user - Token owner.
 * @param {string} [family] - Existing family id when rotating; a new one for a fresh login.
 * @returns {{token: string, family: string, expiresAt: Date}}
 */
export function generateRefreshToken(user, family = crypto.randomUUID()) {
  // Signed refresh JWT with a unique id (jti) so each token hashes differently.
  const token = jwt.sign({ family }, config.jwt.refreshSecret, {
    subject: String(user._id),
    expiresIn: config.jwt.refreshExpiresIn,
    issuer: ISSUER,
    jwtid: crypto.randomUUID(),
  });
  // Expiry time (seconds since epoch) read back from the token.
  const { exp } = jwt.decode(token);
  return { token, family, expiresAt: new Date(exp * 1000) };
}

/**
 * Verifies an access token's signature, expiry and issuer.
 * @param {string} token - Raw JWT.
 * @returns {object} Decoded payload; throws a jsonwebtoken error if invalid.
 */
export const verifyAccessToken = (token) => jwt.verify(token, config.jwt.accessSecret, { issuer: ISSUER });

/**
 * Verifies a refresh token's signature, expiry and issuer.
 * @param {string} token - Raw JWT.
 * @returns {object} Decoded payload; throws a jsonwebtoken error if invalid.
 */
export const verifyRefreshToken = (token) => jwt.verify(token, config.jwt.refreshSecret, { issuer: ISSUER });
