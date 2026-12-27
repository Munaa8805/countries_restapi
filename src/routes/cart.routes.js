import { Router } from 'express';
import * as cartController from '../controllers/cart.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/shopping.validator.js';

// Router mounted at /cart; every route acts on the signed-in user's own cart.
const router = Router();
router.use(authMiddleware);

router.get('/', cartController.getCart);
router.delete('/', cartController.clearCart);
router.post('/items', validateRequest(schemas.addCartItemSchema), cartController.addItem);
router.patch('/items/:productId', validateRequest(schemas.updateCartItemSchema), cartController.updateItem);
router.delete('/items/:productId', validateRequest(schemas.productParamSchema), cartController.removeItem);

export default router;
