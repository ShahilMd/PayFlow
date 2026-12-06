interface PostgreSqlError extends Error {
  code: string;
  constraint?: string;
}

export const isPostgresError = (
  error: unknown,
): error is PostgreSqlError => {
  return (
    error instanceof Error &&
    'code' in error &&
    typeof error.code === 'string'
  );
};

export const isUniqueViolation = (error: unknown): boolean => {
  return isPostgresError(error) && error.code === '23505';
};