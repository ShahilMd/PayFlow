import { createServer, type Server } from 'node:http';

import { app } from './app.js';
import { config } from './config/env.js';
import { logger } from './config/logger.js';
import { closeDatabasePool, verifyDatabaseConnection } from './database/index.js';
import { DOCS_BASE_PATH } from './modules/docs/docs.routes.js';

let isShuttingDown = false;

const DOC_URL = `${config.SERVER_URL}${config.PORT}${DOCS_BASE_PATH}`;

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening);
      reject(error);
    };

    const onListening = () => {
      server.off('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

function closeHttpServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function shutdown(server: Server, reason: string, exitCode: number): Promise<void> {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ reason }, 'Graceful shutdown started');

  let failed = false;

  // Stop accepting new connections, then let in-flight requests finish.
  try {
    server.closeIdleConnections();
    await closeHttpServer(server);
    logger.info('HTTP server closed');
  } catch (error) {
    failed = true;
    logger.error({ err: error }, 'Failed to close HTTP server');
  }

  // Always close the pool, even if the HTTP server failed to close.
  try {
    await closeDatabasePool();
  } catch (error) {
    failed = true;
    logger.error({ err: error }, 'Failed to close database pool');
  }

  logger.info('Graceful shutdown complete');
  process.exitCode = failed ? 1 : exitCode;
}

function registerShutdownHandlers(server: Server): void {
  process.once('SIGTERM', () => void shutdown(server, 'SIGTERM', 0));
  process.once('SIGINT', () => void shutdown(server, 'SIGINT', 0));

  process.once('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection');
    void shutdown(server, 'unhandledRejection', 1);
  });

  process.once('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    void shutdown(server, 'uncaughtException', 1);
  });
}

async function start(): Promise<void> {
  // Connect and verify PostgreSQL before accepting traffic.
  await verifyDatabaseConnection();

  const server = createServer(app);
  await listen(server, config.PORT);

  logger.info(
    {
      port: config.PORT,
      environment: config.NODE_ENV,
      baseUrl: `${config.BASE_URL}/${config.API_VERSION}`,
      docUrl: DOC_URL
    },
    'PayFlow API is listening',
  );

  registerShutdownHandlers(server);
}

void start().catch(async (error: unknown) => {
  logger.error({ err: error }, 'Failed to start server');

  try {
    await closeDatabasePool();
  } catch (closeError) {
    logger.error({ err: closeError }, 'Failed to close database pool after startup failure');
  }

  process.exitCode = 1;
});
