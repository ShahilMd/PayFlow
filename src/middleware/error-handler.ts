import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import { isProduction } from '../config/env.js';
import { AppError, isHttpErrorLike, ValidationError, type FieldError } from '../errors/index.js';
import type { ApiErrorResponse } from '../types/api.js';

interface NormalizedError {
  statusCode: number;
  message: string;
  errors?: FieldError[];
}

function toFieldErrors(error: ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function normalizeError(error: unknown): NormalizedError {
  if (error instanceof ValidationError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
      errors: error.errors,
    };
  }

  // Defensive: a ZodError should normally be converted by validateBody first.
  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      message: 'Validation failed',
      errors: toFieldErrors(error),
    };
  }

  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
    };
  }

  // Errors thrown by Express/body-parser (for example malformed JSON) expose a status.
  if (isHttpErrorLike(error)) {
    const status = error.status ?? error.statusCode;

    if (typeof status === 'number' && status >= 400 && status < 600) {
      return {
        statusCode: status,
        message: error.expose && error.message ? error.message : 'Request failed',
      };
    }
  }

  return {
    statusCode: 500,
    message: 'Internal Server Error',
  };
}

/** Keeps client-error logs small while still identifying the failing request. */
function toLoggableError(error: unknown): unknown {
  return error instanceof Error ? { name: error.name, message: error.message } : error;
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  const { statusCode, message, errors } = normalizeError(error);

  if (statusCode >= 500) {
    req.log.error({ err: error, statusCode }, message);
  } else {
    req.log.warn({ err: toLoggableError(error), statusCode }, message);
  }

  const response: ApiErrorResponse = {
    success: false,
    statusCode,
    message,
    ...(errors && { errors }),
  };

  if (!isProduction && error instanceof Error) {
    response.stack = error.stack;
  }

  res.status(statusCode).json(response);
}
