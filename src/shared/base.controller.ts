import type { NextFunction, Response } from 'express';

import type { ApiPaginatedResponse, ApiSuccessResponse } from '../types/api.js';

/**
 * Base class for controllers.
 *
 * Controllers translate a service result into the HTTP envelope and nothing
 * else: they never run SQL and they never format errors. Business failures are
 * thrown by services and rendered by the global error handler.
 */
export abstract class BaseController {

  protected handleError(error: unknown, next: NextFunction): void {
      next(error);
  }
  
  /** Sends the standard success envelope. */
  protected sendResponse<T>(
    res: Response<ApiSuccessResponse<T>>,
    statusCode: number,
    message: string,
    data?: T,
  ): void {
    const body: ApiSuccessResponse<T> =
      data !== undefined
        ? { success: true, statusCode, message, data }
        : { success: true, statusCode, message };

    res.status(statusCode).json(body);
  }

  /** Sends the standard success envelope plus pagination metadata. */
  protected sendPaginatedResponse<T>(
    res: Response<ApiPaginatedResponse<T>>,
    statusCode: number,
    message: string,
    data: T,
    pagination: ApiPaginatedResponse<T>['pagination'],
  ): void {
    res.status(statusCode).json({ success: true, statusCode, message, data, pagination });
  }
}
