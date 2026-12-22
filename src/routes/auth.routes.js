import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';
import { uploadSingleImage } from '../middleware/upload.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/auth.validator.js';

// Router mounted at /auth.
const router = Router();

// Public endpoints (credential endpoints use the stricter authLimiter).
router.post('/register', authLimiter, validateRequest(schemas.registerSchema), authController.register);
router.post('/login', authLimiter, validateRequest(schemas.loginSchema), authController.login);
router.post('/logout', validateRequest(schemas.refreshTokenSchema), authController.logout);
router.post('/refresh-token', validateRequest(schemas.refreshTokenSchema), authController.refreshToken);
router.post('/forgot-password', authLimiter, validateRequest(schemas.forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authLimiter, validateRequest(schemas.resetPasswordSchema), authController.resetPassword);
router.post('/verify-email', validateRequest(schemas.verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verification', authLimiter, validateRequest(schemas.resendVerificationSchema), authController.resendVerification);

// Endpoints for the logged-in user.
router.get('/me', authMiddleware, authController.getMe);
router.patch('/me', authMiddleware, validateRequest(schemas.updateProfileSchema), authController.updateMe);
router.patch('/me/avatar', authMiddleware, ...uploadSingleImage('avatar'), authController.updateAvatar);
router.patch('/change-password', authMiddleware, authLimiter, validateRequest(schemas.changePasswordSchema), authController.changePassword);

export default router;
