

import type { Request, Response, NextFunction } from 'express';
import { isHttpError } from 'http-errors';
import { ZodError } from 'zod';
import { config } from '../infrastructure/config/env.js';
import { AppError, ValidationError} from '../infrastructure/errors/index.js';

interface ValidationErrorDetail {
    field: string;
    message: string;
    value?: unknown;
}


const errorMiddleware = (err: Error, req: Request, res: Response, _next: NextFunction): void => {
    let statusCode = 500;
    let message = 'Internal Server Error';
    let errors: ValidationErrorDetail[] | undefined = undefined;

    if (res.headersSent) {
        return _next(err);
    }

    if (err instanceof ValidationError) {
        statusCode = err.statusCode;
        message = err.message;
        errors = err.errors;
    } else if (err instanceof ZodError) {
        // Belt-and-suspenders: catch any ZodError that bypasses validateBody middleware
        statusCode = 400;
        message = 'Validation failed';
        errors = err.issues.map((issue) => ({
            field: issue.path.join('.') || 'unknown',
            message: issue.message,
        }));
    } else if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
    } else if (isHttpError(err)) {
        statusCode = err.status;
        message = err.expose ? err.message : 'An error occurred';
    }

    // pino-http types req.log as always-defined, but it is absent when an error
    // is thrown before pino-http processes the request (e.g. the docs route).
    const log = (req as Request & {
        log?: {
            error: (bindings: object, message: string) => void;
            warn: (bindings: object, message: string) => void;
        };
    }).log;
    if (statusCode >= 500) {
        log?.error({ err, statusCode }, message);
    } else if (config.NODE_ENV !== 'production') {
        log?.warn({ err: { name: err.name, message: err.message }, statusCode }, message);
    }

    // Construct the response object
    // Include stack trace in non-production environments for debugging
    const response: Record<string, unknown> = {
        success: false,
        statusCode,
        message,
        ...(errors && { errors }),
        ...(config.NODE_ENV !== 'production' && { stack: err.stack }),
    };

    res.status(statusCode).json(response);
};

export default errorMiddleware;