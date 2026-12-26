import { apiReference } from '@scalar/express-api-reference';
import express, { type Router } from 'express';
import helmet from 'helmet';

import { config } from '../../config/env.js';
import { buildOpenApiDocument } from './openapi/build-openapi.js';

export const API_BASE_PATH = `${config.BASE_URL}/${config.API_VERSION}`;
export const DOCS_BASE_PATH = `${API_BASE_PATH}/docs`;
export const OPENAPI_SPEC_PATH = `${DOCS_BASE_PATH}/openapi.json`;

// Scalar loads its UI bundle from jsDelivr and boots with an inline script, so
// the docs route gets a CSP tailored to that instead of the stricter global one.
const docsHelmet = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'", 'data:', 'https:'],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'", 'https://cdn.jsdelivr.net'],
      workerSrc: ["'self'", 'blob:'],
    },
  },
  crossOriginEmbedderPolicy: false,
});

/**
 * Serves the generated OpenAPI document and the Scalar API reference UI.
 * Kept separate from the API modules so docs concerns never leak into them.
 */
export function createDocsRouter(): Router {
  const router = express.Router();
  const document = buildOpenApiDocument({ basePath: API_BASE_PATH });

  router.use(docsHelmet);

  router.get('/openapi.json', (_req, res) => {
    res.type('application/json').json(document);
  });

  router.get(
    '/',
    apiReference({
      url: OPENAPI_SPEC_PATH,
      pageTitle: 'PayFlow API Reference',
    }),
  );

  return router;
}

export const docsRouter = createDocsRouter();
