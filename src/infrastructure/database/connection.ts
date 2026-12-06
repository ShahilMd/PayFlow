import logger from "../config/logger.js";
import pool from "./pool.js";


export const connectDatabase = async (): Promise<void> => {
    try {
        const client = await pool.connect();
        try {
        await client.query('SELECT 1');
        logger.info('PostgreSQL connection verified');
        } finally {
        client.release();
        }
    } catch (error) {
        logger.error({ err: error }, 'Failed to connect to PostgreSQL');
        throw error; // Re-throw so start().catch() halts startup
    }
};

export const closeDatabase = async (): Promise<void> => {
  await pool.end();
  logger.info('PostgreSQL pool closed');
};