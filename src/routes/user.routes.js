import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as userController from '../controllers/user.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/user.validator.js';

// Router mounted at /users.
const router = Router();

// Every user-management route requires a logged-in user.
router.use(authMiddleware);

// List (admin/manager) and create (admin).
router
  .route('/')
  .get(authorizeRoles(ROLES.ADMIN, ROLES.MANAGER), validateRequest(schemas.listUsersSchema), userController.listUsers)
  .post(authorizeRoles(ROLES.ADMIN), validateRequest(schemas.createUserSchema), userController.createUser);

// Read (admin/manager), update and delete (admin).
router
  .route('/:id')
  .get(authorizeRoles(ROLES.ADMIN, ROLES.MANAGER), validateRequest(schemas.userIdSchema), userController.getUser)
  .patch(authorizeRoles(ROLES.ADMIN), validateRequest(schemas.updateUserSchema), userController.updateUser)
  .delete(authorizeRoles(ROLES.ADMIN), validateRequest(schemas.userIdSchema), userController.deleteUser);

export default router;
