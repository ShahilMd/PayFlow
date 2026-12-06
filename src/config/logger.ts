import pino from 'pino';

import { isDevelopment } from './env.js';

/**
 * Fields that must never reach a log sink, regardless of log level.
 * Paths mirror the shape pino-http serializes for requests and responses.
 */
const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.token',
  'req.body.refreshToken',
  'req.body.accessToken',
];

export const logger = pino({
  level: isDevelopment ? 'debug' : 'info',
  base: { service: 'payflow-backend' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: REDACTED_PATHS,
    censor: '[REDACTED]',
  },

  // pino-pretty is a devDependency, so it is only loaded in development.
  ...(isDevelopment && {
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
        singleLine: false,
        messageFormat: '{msg}',
      },
    },
  }),
});
