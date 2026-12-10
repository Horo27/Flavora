import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { UPLOADS_DIR } from './lib/storage/index.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import adminRoutes from './modules/admin/routes.js';
import authRoutes from './modules/auth/routes.js';
import collectionRoutes from './modules/collections/routes.js';
import cookingRoutes from './modules/cooking/routes.js';
import gamificationRoutes from './modules/gamification/routes.js';
import followRoutes from './modules/follows/routes.js';
import helpRoutes from './modules/help/routes.js';
import moderationRoutes from './modules/moderation/routes.js';
import notificationRoutes from './modules/notifications/routes.js';
import recipeRoutes from './modules/recipes/routes.js';
import reportRoutes from './modules/reports/routes.js';
import socialRoutes from './modules/social/routes.js';
import taxonomyRoutes from './modules/taxonomy/routes.js';
import userRoutes from './modules/users/routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Doar pentru STORAGE_DRIVER=local; în producție imaginile vin de pe Cloudinary.
  if (env.STORAGE_DRIVER === 'local') {
    app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d', fallthrough: false }));
  }

  const api = express.Router();
  api.get('/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });
  api.use('/auth', authRoutes);
  api.use('/users', userRoutes);
  api.use('/recipes', recipeRoutes);
  api.use('/gamification', gamificationRoutes);
  api.use('/collections', collectionRoutes);
  api.use('/reports', reportRoutes);
  api.use('/moderation', moderationRoutes);
  api.use('/admin', adminRoutes);
  api.use('/notifications', notificationRoutes);
  api.use('/', cookingRoutes); // /recipes/:id/cooked, /cooked/:id
  api.use('/', helpRoutes); // /recipes/:id/help, /help/:id/answers, /answers/:id/useful
  api.use('/', followRoutes); // /users/:id/follow, /feed
  api.use('/', socialRoutes); // /recipes/:id/like, /recipes/:id/comments, /comments/:id
  api.use('/', taxonomyRoutes); // /categories, /techniques, /ingredients

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
