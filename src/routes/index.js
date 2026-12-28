import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import cardRoutes from './card.routes.js';
import cartRoutes from './cart.routes.js';
import categoryRoutes from './category.routes.js';
import countryRoutes from './country.routes.js';
import favoriteRoutes from './favorite.routes.js';
import orderRoutes from './order.routes.js';
import productRoutes from './product.routes.js';
import userRoutes from './user.routes.js';

// Root API router, mounted at config.apiPrefix (e.g. /api/v1).
const router = Router();

/** GET /health: reports API and database status (503 when the database is down). */
router.get('/health', (_req, res) => {
  // "up" when Mongoose is connected (readyState 1), otherwise "down".
  const database = mongoose.connection.readyState === 1 ? 'up' : 'down';
  res.status(database === 'up' ? 200 : 503).json({
    success: database === 'up',
    message: database === 'up' ? 'OK' : 'Database unavailable',
    data: { status: database === 'up' ? 'ok' : 'degraded', database, uptime: Math.round(process.uptime()) },
    pagination: null,
  });
});

// Feature routers.
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/countries', countryRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/cards', cardRoutes);
router.use('/favorites', favoriteRoutes);
router.use('/orders', orderRoutes);

export default router;
