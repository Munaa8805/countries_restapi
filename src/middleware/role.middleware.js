import { ApiError } from '../utils/ApiError.js';

/**
 * Restricts a route to the given roles. Use after authMiddleware.
 * @example router.delete('/:id', authMiddleware, authorizeRoles(ROLES.ADMIN), handler)
 * @param {...string} roles - Roles allowed to access the route.
 * @returns {Function} Express middleware.
 */
export const authorizeRoles =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    return next();
  };
