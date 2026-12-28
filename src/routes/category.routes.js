import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as categoryController from '../controllers/category.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/category.validator.js';

// Router mounted at /categories.
const router = Router();
// Middleware chain: logged in as an admin or manager.
const editors = [authMiddleware, authorizeRoles(ROLES.ADMIN, ROLES.MANAGER)];
// Middleware chain: logged in as an admin.
const admins = [authMiddleware, authorizeRoles(ROLES.ADMIN)];

// Public reads
router.get('/', categoryController.listCategories);
router.get('/:id', validateRequest(schemas.categoryIdSchema), categoryController.getCategory);

// Writes: admins and managers; deletion: admins only
router.post('/', ...editors, validateRequest(schemas.createCategorySchema), categoryController.createCategory);
router.patch('/:id', ...editors, validateRequest(schemas.updateCategorySchema), categoryController.updateCategory);
router.delete('/:id', ...admins, validateRequest(schemas.categoryIdSchema), categoryController.deleteCategory);

export default router;
