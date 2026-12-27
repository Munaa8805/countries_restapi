import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import multer from 'multer';
import { config } from '../config/environment.js';
import { HTTP_STATUS } from '../constants/index.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

/**
 * Catch-all for requests that matched no route: forwards a 404 ApiError.
 */
export const notFoundHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

// Client-facing messages for multer upload error codes.
const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: `File is too large. Maximum size is ${Math.round(config.upload.maxFileSizeBytes / 1024 / 1024)}MB`,
  LIMIT_FILE_COUNT: `Too many files. Maximum is ${config.upload.maxFiles}`,
  LIMIT_UNEXPECTED_FILE: 'Unexpected file field',
};

/**
 * Maps known library errors onto ApiError; returns null for unknown errors.
 * @param {any} err - Whatever was thrown or passed to next().
 * @returns {ApiError|null}
 */
function normalizeError(err) {
  if (err instanceof ApiError) return err;

  // Mongoose schema validation failed: list each invalid field.
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.validation(errors);
  }

  // A value could not be cast to the schema type (e.g. a bad ObjectId).
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value for ${err.path}`, [{ field: err.path, message: 'Invalid identifier' }]);
  }

  // Two requests changed the same document at once (e.g. a double click on "Add to Cart").
  if (err instanceof mongoose.Error.VersionError) {
    return ApiError.conflict('This was just changed by another request. Please try again');
  }

  // MongoDB duplicate key error on a unique index.
  if (err?.code === 11000) {
    // Names of the fields that collided.
    const fields = Object.keys(err.keyValue ?? err.keyPattern ?? {});
    return ApiError.conflict(
      `${fields.join(', ') || 'Field'} already exists`,
      fields.map((field) => ({ field, message: `${field} must be unique` })),
    );
  }

  // JWT verification failures.
  if (err instanceof jwt.TokenExpiredError) return ApiError.unauthorized('Token has expired');
  if (err instanceof jwt.JsonWebTokenError) return ApiError.unauthorized('Invalid token');

  // File upload limit errors.
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? HTTP_STATUS.PAYLOAD_TOO_LARGE : HTTP_STATUS.BAD_REQUEST;
    return new ApiError(status, MULTER_MESSAGES[err.code] ?? err.message);
  }

  // Body-parser errors (malformed JSON, payload too large) carry an HTTP status.
  if (err?.type === 'entity.parse.failed') return ApiError.badRequest('Malformed JSON in request body');
  if (err?.type === 'entity.too.large') return new ApiError(HTTP_STATUS.PAYLOAD_TOO_LARGE, 'Request body is too large');

  return null;
}

/**
 * Central Express error handler. Sends { success: false, message, errors }.
 * Unknown errors become a generic 500 (with the stack in development only).
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, _next) => {
  // The error as an ApiError, or null if it is unexpected.
  const apiError = normalizeError(err);

  if (!apiError) {
    logger.error(err);
    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error',
      errors: [],
      ...(config.isDevelopment && { stack: err?.stack }),
    });
  }

  if (apiError.statusCode >= 500) logger.error(err);

  return res.status(apiError.statusCode).json({
    success: false,
    message: apiError.message,
    errors: apiError.errors ?? [],
  });
};
