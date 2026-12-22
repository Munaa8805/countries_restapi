import { HTTP_STATUS } from '../constants/index.js';

/**
 * Operational error with an HTTP status. Anything thrown that is not an ApiError
 * is treated as an unexpected failure and reported as a generic 500.
 */
export class ApiError extends Error {
  /**
   * @param {number} statusCode - HTTP status to respond with.
   * @param {string} message - Human-readable error message.
   * @param {Array<{field: string, message: string}>} [errors] - Per-field error details.
   */
  constructor(statusCode, message, errors = []) {
    super(message);
    this.name = 'ApiError';
    // HTTP status code sent to the client.
    this.statusCode = statusCode;
    // Field-level error details included in the response body.
    this.errors = errors;
    // Marks the error as expected (safe to show to the client).
    this.isOperational = true;
  }

  /** 400 Bad Request. */
  static badRequest(message = 'Bad request', errors = []) {
    return new ApiError(HTTP_STATUS.BAD_REQUEST, message, errors);
  }

  /** 401 Unauthorized: missing or invalid credentials. */
  static unauthorized(message = 'Authentication required') {
    return new ApiError(HTTP_STATUS.UNAUTHORIZED, message);
  }

  /** 403 Forbidden: authenticated but not allowed. */
  static forbidden(message = 'You do not have permission to perform this action') {
    return new ApiError(HTTP_STATUS.FORBIDDEN, message);
  }

  /** 404 Not Found. */
  static notFound(message = 'Resource not found') {
    return new ApiError(HTTP_STATUS.NOT_FOUND, message);
  }

  /** 409 Conflict: e.g. a unique field already exists. */
  static conflict(message = 'Resource already exists', errors = []) {
    return new ApiError(HTTP_STATUS.CONFLICT, message, errors);
  }

  /** 422 Unprocessable Entity: request failed validation. */
  static validation(errors = [], message = 'Validation failed') {
    return new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, message, errors);
  }
}
