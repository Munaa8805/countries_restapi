/**
 * Wraps an async route handler so rejected promises reach the error middleware.
 * (Express 5 does this natively, but the wrapper keeps handlers explicit and portable.)
 * @param {Function} handler - Async (req, res, next) handler.
 * @returns {Function} Express middleware that forwards errors to next().
 */
export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
