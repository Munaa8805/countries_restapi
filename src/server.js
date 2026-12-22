import { connectDatabase, disconnectDatabase } from './config/database.js';
import { config } from './config/environment.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

/**
 * Boots the API: connects to MongoDB, starts the HTTP server and
 * registers signal handlers for a graceful shutdown.
 */
async function start() {
  await connectDatabase();

  // Fully configured Express application.
  const app = createApp();
  // Underlying Node HTTP server, kept so it can be closed on shutdown.
  const server = app.listen(config.port, () => {
    logger.info(`Server running in ${config.env} mode on port ${config.port}`);
    logger.info(`API: ${config.publicUrl}${config.apiPrefix} | Docs: ${config.publicUrl}/api-docs`);
  });

  /**
   * Stops accepting new connections, closes the database and exits.
   * @param {string} signal - Name of the OS signal that triggered the shutdown.
   */
  const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down gracefully`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    // Force exit if connections do not close in time.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Crash on any promise rejection nobody handled, so the process manager can restart a clean instance.
process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason instanceof Error ? reason.stack : reason}`);
  process.exit(1);
});

start().catch((error) => {
  logger.error(`Failed to start server: ${error.message}`);
  process.exit(1);
});
