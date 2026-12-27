import { Router } from 'express';
import * as favoriteController from '../controllers/favorite.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/shopping.validator.js';

// Router mounted at /favorites; every route acts on the signed-in user's own list.
const router = Router();
router.use(authMiddleware);

router.get('/', validateRequest(schemas.listFavoritesSchema), favoriteController.listFavorites);
router.put('/:productId', validateRequest(schemas.productParamSchema), favoriteController.addFavorite);
router.delete('/:productId', validateRequest(schemas.productParamSchema), favoriteController.removeFavorite);

export default router;
