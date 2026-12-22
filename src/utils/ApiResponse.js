import { HTTP_STATUS } from '../constants/index.js';

/**
 * Sends the standard success envelope:
 * { success: true, message, data, pagination }
 */
export class ApiResponse {
  /**
   * Sends a success response with any status code.
   * @param {import('express').Response} res - Express response.
   * @param {{statusCode?: number, message?: string, data?: any, pagination?: object|null}} [options]
   */
  static send(res, { statusCode = HTTP_STATUS.OK, message = 'Success', data = null, pagination = null } = {}) {
    return res.status(statusCode).json({ success: true, message, data, pagination });
  }

  /** 200 OK with data and optional pagination metadata. */
  static ok(res, data, message = 'Data retrieved successfully', pagination = null) {
    return ApiResponse.send(res, { statusCode: HTTP_STATUS.OK, message, data, pagination });
  }

  /** 201 Created with the new resource. */
  static created(res, data, message = 'Created successfully') {
    return ApiResponse.send(res, { statusCode: HTTP_STATUS.CREATED, message, data });
  }

  /** 204 No Content with an empty body. */
  static noContent(res) {
    return res.status(HTTP_STATUS.NO_CONTENT).end();
  }
}
