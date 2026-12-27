import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as orderController from '../controllers/order.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/shopping.validator.js';

// Router mounted at /orders. Customers reach only their own orders (enforced in the service).
const router = Router();
router.use(authMiddleware);

router.post('/', validateRequest(schemas.createOrderSchema), orderController.createOrder);
router.get('/', validateRequest(schemas.listOrdersSchema), orderController.listOrders);
router.get('/:id', validateRequest(schemas.orderIdSchema), orderController.getOrder);
router.post('/:id/cancel', validateRequest(schemas.orderIdSchema), orderController.cancelOrder);
router.patch(
  '/:id/status',
  authorizeRoles(ROLES.ADMIN, ROLES.MANAGER),
  validateRequest(schemas.updateOrderStatusSchema),
  orderController.updateOrderStatus,
);

export default router;
