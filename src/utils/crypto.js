import crypto from 'node:crypto';

/**
 * Random URL-safe token for emailed links (reset password, verify email).
 * @param {number} [bytes=32] - Number of random bytes (the hex string is twice as long).
 * @returns {string} Hex-encoded token.
 */
export const generateRandomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

/**
 * One-way hash used to store tokens so a database leak does not expose usable tokens.
 * @param {string} token - Raw token.
 * @returns {string} SHA-256 hex digest.
 */
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
