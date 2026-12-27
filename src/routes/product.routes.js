import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as productController from '../controllers/product.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { uploadMultipleImages } from '../middleware/upload.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/product.validator.js';

// Router mounted at /products.
const router = Router();
// Middleware chain: logged in as an admin or manager.
const editors = [authMiddleware, authorizeRoles(ROLES.ADMIN, ROLES.MANAGER)];
// Middleware chain: logged in as an admin.
const admins = [authMiddleware, authorizeRoles(ROLES.ADMIN)];

// Public reads
router.get('/', validateRequest(schemas.listProductsSchema), productController.listProducts);
router.get('/:id', validateRequest(schemas.productIdSchema), productController.getProduct);

// Writes: admins and managers; deletion: admins only
router.post('/', ...editors, validateRequest(schemas.createProductSchema), productController.createProduct);
router.patch('/:id', ...editors, validateRequest(schemas.updateProductSchema), productController.updateProduct);
router.delete('/:id', ...admins, validateRequest(schemas.productIdSchema), productController.deleteProduct);

// Images
router.post(
  '/:id/images',
  ...editors,
  validateRequest(schemas.productIdSchema),
  ...uploadMultipleImages('images'),
  productController.uploadImages,
);
router.delete('/:id/images/:imageId', ...editors, validateRequest(schemas.productImageSchema), productController.deleteImage);

// Reviews: public reads, any signed-in user can write
router.get('/:id/reviews', validateRequest(schemas.listReviewsSchema), productController.listReviews);
router.post('/:id/reviews', authMiddleware, validateRequest(schemas.createReviewSchema), productController.createReview);
router.delete('/:id/reviews/:reviewId', authMiddleware, validateRequest(schemas.reviewIdSchema), productController.deleteReview);

export default router;
