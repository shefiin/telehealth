import dotenv from 'dotenv';
dotenv.config();


import app from './app';
import { pool } from './core/database/connection';


const PORT = parseInt(process.env.PORT || '5000', 10);

const server = app.listen(PORT, () => {
  console.log(`🚀 Telehealth Engine running in ${process.env.NODE_ENV || 'development'} mode`);
  console.log(`📡 Server listening on http://localhost:${PORT}`);
  console.log(`🩺 Health check available at http://localhost:${PORT}/health`);
});


const gracefulShutdown = async (signal: string) => {
  console.log(`\n[${signal}] Termination signal received. Closing HTTP server gracefully...`);
  // Step A: Stop accepting new HTTP requests
  server.close(async () => {
    console.log('🛑 HTTP server closed.');
    // Step B: Drain and close database pool connections cleanly
    try {
      console.log('🔌 Closing database pool connections...');
      await pool.end();
      console.log('✅ Database connections closed cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('❌ Error during database pool shutdown:', err);
      process.exit(1);
    }
  });
  // Step C: Force shutdown after 10 seconds if connections are hanging
  setTimeout(() => {
    console.error('⚠️ Forcing process shutdown after timeout.');
    process.exit(1);
  }, 10000);
};
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));