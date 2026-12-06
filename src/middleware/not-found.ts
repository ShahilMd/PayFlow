import type { NextFunction, Request, Response } from 'express';

import { NotFoundError } from '../errors/index.js';

/** Converts unmatched routes into a 404 handled by the global error handler. */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Cannot ${req.method} ${req.originalUrl}`));
}
