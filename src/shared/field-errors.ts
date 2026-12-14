import type { ZodError } from 'zod';

import type { FieldError } from '../errors/index.js';

/**
 * Flattens a ZodError into the `errors` array of the error envelope.
 * A bare `body` field name is used when the issue has no path (root level).
 */
export function toFieldErrors(error: ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}
