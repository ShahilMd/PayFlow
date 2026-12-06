import type { Server } from "http";
import type { Application } from "express";
import app from "./app.js";
import { config } from "./infrastructure/config/env.js";
import logger from "./infrastructure/config/logger.js";
import { closeDatabase, connectDatabase } from "./infrastructure/database/connection.js";

const closeServer = (server: Server): Promise<void> => {
    return new Promise((resolve, reject) => {
        server.close((err) => {
            if (err) {
                reject(err);
                return;
            }

            resolve();
        });
    });
};

const startServer = (app: Application, port: number): Promise<Server> => {
  return new Promise((resolve, reject) => {
    const server = app.listen(port);
    const baseUrl = `http://localhost:${port}`


    const onError = (err: NodeJS.ErrnoException) => {
      server.off("listening", onListening);
      reject(err);
    };

    const onListening = () => {
      server.off("error", onError);
      logger.info(`Server is running on : ${baseUrl}`) 
      resolve(server);
    };

    server.once("error", onError);
    server.once("listening", onListening);
  });
};

const shutDown = async (server: Server, exitCode:number = 0): Promise<void> => {
    logger.info("Graceful shutdown started")
    let hasError = false;

  // Step 1: Close HTTP server first so in-flight requests can finish using the DB
  try {
    await closeServer(server);
    logger.info('HTTP server closed');
  } catch (error) {
    hasError = true;
    logger.error({ err: error }, 'Error closing HTTP server');
  }

  // Step 2: Always close the database pool regardless of whether Step 1 threw
  try {
    await closeDatabase();
  } catch (error) {
    hasError = true;
    logger.error({ err: error }, 'Error closing PostgreSQL pool');
  }

  process.exitCode = hasError ? 1 : 0;
}



async function start(){

    // 1. Connect and verify PostgreSQL first
  await connectDatabase();

   // 2. Start HTTP server only after DB connection succeeds
    const server = await startServer(app, config.PORT);

    logger.info({ port: config.PORT, environment: config.NODE_ENV });

    let isShuttingDown = false
    const handleShutdown = (signal: string, exitCode:number ) =>{
        logger.info({ signal }, "Shutdown signal received");
        if (isShuttingDown) return
        isShuttingDown = true
        void shutDown(server, exitCode)
    }

    process.on("SIGTERM", () => handleShutdown("SIGTERM", 0))
    process.on("SIGINT", () => handleShutdown("SIGINT", 0))
    process.on("unhandledRejection", (reason) =>{
        logger.error({reason}, "Unhandled rejection ")
        handleShutdown("unhandledRejection", 1)
    })

} 

start().catch(async (err: unknown) => {
    await closeDatabase(); // Ensure the database pool is closed on startup failure
    logger.error({err}, "Failed to start server")
    process.exitCode = 1
})