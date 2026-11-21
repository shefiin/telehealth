import { Pool, QueryResult, QueryResultRow } from 'pg';
import dotenv from 'dotenv';
import { logger } from '@core/logger/logger';

dotenv.config();


export const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5433', 10),
  user: process.env.DB_USER || 'telehealth_user',
  password: process.env.DB_PASSWORD || 'telehealth_pass',
  database: process.env.DB_NAME || 'telehealth_db',
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  connectionTimeoutMillis: 2000, // Return an error if connection takes > 2 seconds
});


pool.on('error', (err) => {
  logger.error({ err }, '[Database Pool Error]: Unexpected error on idle client');
  process.exit(-1);
});

export const query = async <T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> => {
  const start = Date.now();
  const res = await pool.query<T>(text, params);
  const duration = Date.now() - start;

  logger.debug({ durationMs: duration, rowCount: res.rowCount }, '[DB Query] executed');

  return res;
};