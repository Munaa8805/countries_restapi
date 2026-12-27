import { z } from 'zod';
import { address, email, nonEmpty, password, personName, phone } from './common.validator.js';

/** POST /auth/register: name, email and a strong password. */
export const registerSchema = { body: z.object({ name: personName, email, password }) };

/** POST /auth/login: any non-empty password (strength rules are not re-checked on login). */
export const loginSchema = { body: z.object({ email, password: z.string().min(1, 'Password is required').max(72) }) };

/** Web clients send the refresh token as an httpOnly cookie; mobile clients send it in the body. */
export const refreshTokenSchema = { body: z.object({ refreshToken: z.string().min(1).optional() }) };

/** POST /auth/forgot-password: the account's email. */
export const forgotPasswordSchema = { body: z.object({ email }) };

/** POST /auth/reset-password: the emailed token and the new password. */
export const resetPasswordSchema = { body: z.object({ token: z.string().trim().min(1), password }) };

/** POST /auth/verify-email: the emailed verification token. */
export const verifyEmailSchema = { body: z.object({ token: z.string().trim().min(1) }) };

/** POST /auth/resend-verification: the account's email. */
export const resendVerificationSchema = { body: z.object({ email }) };

/** PATCH /auth/me: profile fields the user may change (at least one). A new address replaces the old one; null removes a phone or address. */
export const updateProfileSchema = {
  body: nonEmpty(
    z.object({
      name: personName.optional(),
      phone: phone.nullable().optional(),
      address: address.nullable().optional(),
    }),
  ),
};

/** PATCH /auth/change-password: current password plus a different, strong new one. */
export const changePasswordSchema = {
  body: z
    .object({ currentPassword: z.string().min(1).max(72), newPassword: password })
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: 'New password must differ from the current password',
      path: ['newPassword'],
    }),
};
