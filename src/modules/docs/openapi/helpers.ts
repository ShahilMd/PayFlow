import type { JsonSchema, OpenApiResponse } from './types.js';

export const bearerSecurity = [{ bearerAuth: [] }];

export function schemaRef(name: string): JsonSchema {
  return { $ref: `#/components/schemas/${name}` };
}

export function jsonContent(
  schemaName: string,
  example?: unknown,
): NonNullable<OpenApiResponse['content']> {
  return {
    'application/json': {
      schema: schemaRef(schemaName),
      ...(example !== undefined && { example }),
    },
  };
}

export function jsonResponse(
  description: string,
  schemaName: string,
  example?: unknown,
): OpenApiResponse {
  return {
    description,
    content: jsonContent(schemaName, example),
  };
}

export function validationErrorResponse(): OpenApiResponse {
  return jsonResponse('Request validation failed', 'ErrorResponse', {
    success: false,
    statusCode: 400,
    message: 'Validation failed',
    errors: [{ field: 'email', message: 'A valid email address is required' }],
  });
}

export function errorResponse(description: string): OpenApiResponse {
  return jsonResponse(description, 'ErrorResponse');
}

export function rateLimitResponse(): OpenApiResponse {
  return {
    description: 'Rate limit exceeded',
    headers: {
      'Retry-After': {
        description: 'Seconds to wait before retrying',
        schema: { type: 'integer' },
      },
      'X-RateLimit-Remaining': {
        description: 'Remaining capacity in the limiter bucket',
        schema: { type: 'number' },
      },
    },
    content: jsonContent('RateLimitResponse', {
      error: 'Too Many Requests',
      retryAfter: 10,
    }),
  };
}
