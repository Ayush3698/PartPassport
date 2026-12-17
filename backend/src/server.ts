import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';

async function start(): Promise<void> {
  try {
    await connectDb();
  } catch (err) {
    console.error('[db] MongoDB connection failed. The API will start, but /api/health will report degraded status.');
    console.error('[db]', err instanceof Error ? err.message : err);
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[server] PartPassport API listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
