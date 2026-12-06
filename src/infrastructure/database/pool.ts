// Import Pool from pg.
import pg from 'pg';
import { config } from '../config/env.js';
import logger from '../config/logger.js';


// Create a Pool instance.
const pool = new pg.Pool({
    connectionString: config.NODE_ENV === 'test' ? config.TEST_DATABASE_URL : config.DATABASE_URL,
    max: config.NODE_ENV === 'test' ? 1 : 10, // Optional: Set the maximum number of connections in the pool
    connectionTimeoutMillis: 5000, // Optional: Set a connection timeout (in milliseconds)
    idleTimeoutMillis: 30000, // Optional: Set an idle timeout (in milliseconds)
    statement_timeout: 10000, // Abort any SQL query running longer than 10s
    query_timeout: 10000,     // Client-side query timeout fallback
})


pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle PostgreSQL client');
});

// Export the pool.
export default pool;