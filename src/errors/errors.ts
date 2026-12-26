interface PostgresError extends Error {
  code: string;
  constraint?: string;
}

const UNIQUE_VIOLATION_CODE = '23505';

export function isPostgresError(error: unknown): error is PostgresError {
  return error instanceof Error && 'code' in error && typeof error.code === 'string';
}

/** True when the error is caused by a duplicate value in a UNIQUE constraint. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    isPostgresError(error) &&
    error.code === UNIQUE_VIOLATION_CODE &&
    error.constraint === 'users_email_key'
  );
}
