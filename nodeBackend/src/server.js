'use strict';

/**
 * HTTP server entry point.
 * Connects to the database, then starts listening.
 */

const app = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDatabase, disconnectDatabase } = require('./config/database');

const PORT = env.PORT;

async function startServer() {
  await connectDatabase();

  const server = app.listen(PORT, () => {
    logger.info(`🚀  Church backend running on port ${PORT} [${env.NODE_ENV}]`);
    logger.info(`📖  API docs: http://localhost:${PORT}/api/docs`);
    if (process.env.RUN_DJANGO_INTEGRATION_DIAGNOSTIC === 'true') {
      logger.info('Starting temporary Django integration diagnostic');

      Promise.resolve()
        .then(() => require('./diagnostics/verifyPythonService')())
        .catch((error) => {
          logger.error(
            { message: error.message },
            'Django integration diagnostic could not run'
          );
        });
    }
  });

  // ─── Graceful shutdown ──────────────────────────────────
  async function shutdown(signal) {
    logger.info(`${signal} received — shutting down gracefully`);
    server.close(async () => {
      await disconnectDatabase();
      logger.info('Server closed');
      process.exit(0);
    });

    // Force exit after 10 seconds if connections don't close
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
    shutdown('unhandledRejection');
  });

  process.on('uncaughtException', (err) => {
    logger.error({ err }, 'Uncaught exception');
    shutdown('uncaughtException');
  });

  return server;
}

startServer().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
