import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {pinoHttp} from 'pino-http';
import logger from '../infrastructure/config/logger.js'; // Adjust path if logger.ts is elsewhere

export const httpLogger = pinoHttp({
    // Reuse your configured Pino instance (inherits redaction, transport, base, and level)
    logger,

    // Generate a unique correlation ID per request (or reuse an upstream X-Request-Id header)
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const existingId = req.headers['x-request-id'];
        const id = Array.isArray(existingId) ? existingId[0] : existingId;
        const requestId = id || randomUUID();

        // Echo the ID back to the client for easier debugging/support
        res.setHeader('X-Request-Id', requestId);
        return requestId;
    },

    // Assign log severity based on HTTP status code
    customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) => {
        if (err || res.statusCode >= 500) {
            return 'error';
        }
        if (res.statusCode >= 400) {
            return 'warn';
        }
        return 'info';
    },

    // Clean, scannable log messages for both pino-pretty and log aggregators
    customSuccessMessage: (req: IncomingMessage, res: ServerResponse) => {
        return `${req.method} ${req.url} - ${res.statusCode}`;
    },

    customErrorMessage: (req: IncomingMessage, res: ServerResponse, err: Error) => {
        return `${req.method} ${req.url} - ${res.statusCode} (${err.message})`;
    },

    // Skip noisy health-check probes in production so logs stay clean
    autoLogging: {
        ignore: (req: IncomingMessage) => req.url === '/health',
    },

    // Keep serialized request/response objects lean while preserving your redact paths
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