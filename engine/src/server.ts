import dotenv from 'dotenv';
dotenv.config();

import app from './app';
import { pool } from '@core/database/connection';
import { logger } from '@core/logger/logger';
import { OutboxWorker } from '@modules/identity/infrastructure/workers/outbox.worker';


const PORT = parseInt(process.env.PORT || '5000', 10);
const outboxWorker = new OutboxWorker()

const server = app.listen(PORT, () => {
  outboxWorker.start()
  logger.info({
    event: 'SERVER_STARTED',
    port: PORT,
    env: process.env.NODE_ENV || 'development',
    healthCheck: `http://localhost:${PORT}/health`,
  }, 'Server started successfully');
});


const gracefulShutdown = async (signal: string) => {
  logger.warn({ signal }, `Termination signal received. Closing HTTP server gracefully...`);
  outboxWorker.stop();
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