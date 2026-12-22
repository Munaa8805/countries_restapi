import { rateLimit } from 'express-rate-limit';
import { config } from '../config/environment.js';
import { HTTP_STATUS } from '../constants/index.js';

/**
 * Response sent when a client exceeds a rate limit (429, standard error envelope).
 */
const handler = (_req, res) =>
  res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
    success: false,
    message: 'Too many requests, please try again later',
    errors: [],
  });

/** General limit applied to every API route. */
export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler,
});

/** Stricter limit for credential endpoints to slow down brute-force attempts. */
export const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.authMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler,
});
