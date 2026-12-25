import express from 'express';
import cors from 'cors';
import { ENV } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import healthRoutes from './routes/health.routes';
import authRoutes from './routes/auth.routes';
import configRoutes from './routes/config.routes';
import hostRoutes from './routes/host.routes';
import vmRoutes from './routes/vm.routes';
import tenantRoutes from './routes/tenant.routes';
import eventRoutes from './routes/event.routes';
import bonusRoutes from './routes/bonus.routes';

export function createApp() {
  const app = express();

  // Mandatory hackathon health check (open CORS, responds immediately without DB query)
  app.use('/health', cors(), (_req, res, next) => next());
  app.use('/', healthRoutes);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (ENV.CORS_ORIGIN.includes('*') || ENV.CORS_ORIGIN.includes(origin)) {
          return callback(null, true);
        }
        // Allow localhost dev ports and Vercel preview URLs smoothly
        if (
          origin.startsWith('http://localhost:') ||
          origin.endsWith('.vercel.app')
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({
      service: 'NimbusLab API',
      status: 'ok',
      docs: 'See README.md for full REST API documentation',
      health: '/health',
    });
  });

  // Core API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/config', configRoutes);
  app.use('/api/hosts', hostRoutes);
  app.use('/api/vms', vmRoutes);
  app.use('/api/tenants', tenantRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/bonus', bonusRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({
      error: 'Endpoint not found',
      detail: `${req.method} ${req.originalUrl} does not exist.`,
    });
  });

  // Global error handler
  app.use(errorHandler);

  return app;
}
