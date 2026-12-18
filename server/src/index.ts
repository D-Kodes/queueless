import http from 'node:http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { initSocket, closeSocket } from './sockets/index.js';
import { ensureDemoData, startDemoSimulator } from './demo/seed.js';

async function main() {
  await connectDB(env.MONGODB_URI);
  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);

  if (env.SEED_DEMO) {
    await ensureDemoData();
    startDemoSimulator();
  }

  server.listen(env.PORT, () => logger.info(`QueueLess API listening on :${env.PORT}`));

  // Graceful shutdown: finish in-flight requests, close sockets and DB
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    server.close();
    await closeSocket();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
