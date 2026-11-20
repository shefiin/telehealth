import dotenv from 'dotenv';
dotenv.config();


import app from './app';
import { pool } from './core/database/connection';
import { logger } from './core/logger/logger';


const PORT = parseInt(process.env.PORT || '5000', 10);

const server = app.listen(PORT, () => {
  logger.info({
    event: 'SERVER_STARTED',
    port: PORT,
    env: process.env.NODE_ENV || 'development',
    healthCheck: `http://localhost:${PORT}/health`,
  }, 'Server started successfully');
});


const gracefulShutdown = async (signal: string) => {
  logger.warn({ signal }, `Termination signal received. Closing HTTP server gracefully...`);
  server.close(async () => {
    logger.info('🛑 HTTP server closed.');
    try {
      logger.info('🔌 Closing database pool connections...');
      await pool.end();
      logger.info('✅ Database connections closed cleanly.');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, '❌ Error during database pool shutdown');
      process.exit(1);
    }
  });
  setTimeout(() => {
    logger.error('⚠️ Forcing process shutdown after timeout.');
    process.exit(1);
  }, 10000);
};
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));