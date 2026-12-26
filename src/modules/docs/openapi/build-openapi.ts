import { authPaths } from './paths/auth.paths.js';
import { healthPaths } from './paths/health.paths.js';
import { openApiSchemas } from './schemas.js';
import type { OpenApiDocument } from './types.js';

export const DEFAULT_API_BASE_PATH = '/api/v1';
export const OPENAPI_VERSION = '1.0.0';

export interface BuildOpenApiOptions {
  basePath?: string;
  version?: string;
}

export function buildOpenApiDocument({
  basePath = DEFAULT_API_BASE_PATH,
  version = OPENAPI_VERSION,
}: BuildOpenApiOptions = {}): OpenApiDocument {
  return {
    openapi: '3.1.0',
    info: {
      title: 'PayFlow API',
      version,
      description:
        'Simplified payment platform API covering authentication, wallets, transfers, payments, refunds, and transaction history.',
    },
    servers: [
      {
        url: basePath,
        description: 'API base path',
      },
    ],
    tags: [
      { name: 'Health', description: 'Service liveness checks' },
      { name: 'Auth', description: 'Registration, login, and session lifecycle' },
    ],
    paths: {
      ...healthPaths,
      ...authPaths,
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access token returned by login or token refresh.',
        },
      },
      schemas: openApiSchemas,
    },
  };
}
