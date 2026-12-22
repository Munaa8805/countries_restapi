import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/generateToken.js';

/**
 * Reads the token from an "Authorization: Bearer <token>" header.
 * @param {import('express').Request} req
 * @returns {string|null} The token, or null if the header is missing or malformed.
 */
function extractBearerToken(req) {
  // Raw Authorization header value ('' when absent).
  const header = req.headers.authorization ?? '';
  // Auth scheme (should be "Bearer") and the token itself.
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/**
 * Requires a valid access token (Authorization: Bearer <token>) and attaches req.user.
 * JWT errors (expired / malformed) are translated by the error middleware.
 */
export const authMiddleware = asyncHandler(async (req, _res, next) => {
  // Access token sent by the client.
  const token = extractBearerToken(req);
  if (!token) throw ApiError.unauthorized('Authentication token is missing');

  // Decoded JWT claims (sub = user id, iat = issued-at seconds).
  const payload = verifyAccessToken(token);
  // Current user record, loaded fresh so disabled/deleted users are rejected.
  const user = await User.findById(payload.sub);

  if (!user || !user.isActive) throw ApiError.unauthorized('User no longer exists or is disabled');
  if (user.changedPasswordAfter(payload.iat)) {
    throw ApiError.unauthorized('Password was changed recently. Please log in again');
  }

  req.user = user;
  next();
});
