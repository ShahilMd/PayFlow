import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { pinoHttp } from 'pino-http';

import { logger } from '../config/logger.js';

const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Request logging with a correlation ID on every request.
 * The ID is echoed back as `X-Request-Id` so clients can quote it in support.
 */
export const requestLogger = pinoHttp({
  logger,

  genReqId: (req: IncomingMessage, res: ServerResponse) => {
    const header = req.headers[REQUEST_ID_HEADER];
    const incomingId = Array.isArray(header) ? header[0] : header;
    const requestId = incomingId || randomUUID();

    res.setHeader('X-Request-Id', requestId);
    return requestId;
  },

  customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) => {
    if (err || res.statusCode >= 500) {
      return 'error';
    }

    if (res.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },

  customSuccessMessage: (req: IncomingMessage, res: ServerResponse) =>
    `${req.method} ${req.url} - ${res.statusCode}`,

  customErrorMessage: (req: IncomingMessage, res: ServerResponse, err: Error) =>
    `${req.method} ${req.url} - ${res.statusCode} (${err.message})`,

  // Health probes are frequent and noisy; skip them in every environment.
  autoLogging: {
    ignore: (req: IncomingMessage) => req.url?.endsWith('/health') ?? false,
  },

  serializers: {
    req: (req) => ({
      id: req.id,
      method: req.method,
      url: req.url,
      headers: req.headers,
      remoteAddress: req.remoteAddress,
    }),
    res: (res) => ({
      statusCode: res.statusCode,
      headers: res.headers,
    }),
  },
});
