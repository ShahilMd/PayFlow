import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

import { ValidationError } from '../errors/index.js';
import { toFieldErrors } from '../shared/field-errors.js';

/**
 * Validates `req.body` with a Zod schema.
 * On success, replaces the body with the parsed/transformed value.
 * On failure, forwards a ValidationError to the global error handler.
 */
export function validateBody<TSchema extends ZodType>(schema: TSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(new ValidationError('Validation failed', toFieldErrors(result.error)));
      return;
    }

    req.body = result.data;
    next();
  };
}
