import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import { env } from './config/env';
import { healthRouter } from './routes/health';
import { vehiclesRouter } from './routes/vehicles';
import { repairsRouter } from './routes/repairs';
import { configRouter } from './routes/config';
import { errorHandler, notFound } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

  app.get('/', (_req, res) => {
    res.json({
      name: 'PartPassport API',
      version: '1.0.0',
      docs: '/api/health',
    });
  });

  app.use('/api', healthRouter);
  app.use('/api', vehiclesRouter);
  app.use('/api', repairsRouter);
  app.use('/api', configRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
