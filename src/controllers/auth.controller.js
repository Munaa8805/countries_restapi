import { config } from '../config/environment.js';
import { HTTP_STATUS, REFRESH_TOKEN_COOKIE } from '../constants/index.js';
import * as authService from '../services/auth.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// The refresh cookie is only sent to auth routes, never to the rest of the API.
const cookiePath = `${config.apiPrefix}/auth`;

/**
 * Collects client details stored alongside issued refresh tokens.
 * @param {import('express').Request} req
 * @returns {{ip: string, userAgent: string|undefined}}
 */
const requestContext = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') });

/**
 * Stores the refresh token in an httpOnly cookie for browser clients.
 * @param {import('express').Response} res
 * @param {{refreshToken: string, refreshTokenExpiresAt: Date}} tokens
 */
function setRefreshCookie(res, tokens) {
  res.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: cookiePath,
    expires: tokens.refreshTokenExpiresAt,
  });
}

/**
 * Removes the refresh token cookie (options must match the ones used to set it).
 * @param {import('express').Response} res
 */
const clearRefreshCookie = (res) =>
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: cookiePath,
  });

/**
 * Mobile clients send the token in the body; browsers rely on the httpOnly cookie.
 * An explicitly sent body token wins over a (possibly stale) cookie.
 * @param {import('express').Request} req
 * @returns {string|undefined}
 */
const readRefreshToken = (req) => req.body?.refreshToken ?? req.cookies?.[REFRESH_TOKEN_COOKIE];

/**
 * Builds the response body returned after login, register, refresh and password change.
 * @param {object} user - The authenticated user.
 * @param {{accessToken: string, refreshToken: string}} tokens
 * @returns {object}
 */
const authPayload = (user, tokens) => ({
  user,
  accessToken: tokens.accessToken,
  refreshToken: tokens.refreshToken,
  accessTokenExpiresIn: config.jwt.accessExpiresIn,
});

/** POST /auth/register: creates an account; logs the user in unless email verification is required. */
export const register = asyncHandler(async (req, res) => {
  const { user, tokens } = await authService.register(req.body, requestContext(req));
  if (!tokens) {
    return ApiResponse.created(res, { user }, 'Registration successful. Please verify your email address');
  }
  setRefreshCookie(res, tokens);
  return ApiResponse.created(res, authPayload(user, tokens), 'Registration successful');
});

/** POST /auth/login: checks credentials and issues a token pair. */
export const login = asyncHandler(async (req, res) => {
  const { user, tokens } = await authService.login(req.body, requestContext(req));
  setRefreshCookie(res, tokens);
  return ApiResponse.ok(res, authPayload(user, tokens), 'Login successful');
});

/** POST /auth/refresh-token: rotates the refresh token and issues a new access token. */
export const refreshToken = asyncHandler(async (req, res) => {
  const { user, tokens } = await authService.refresh(readRefreshToken(req), requestContext(req));
  setRefreshCookie(res, tokens);
  return ApiResponse.ok(res, authPayload(user, tokens), 'Token refreshed successfully');
});

/** POST /auth/logout: revokes the refresh token and clears the cookie. */
export const logout = asyncHandler(async (req, res) => {
  await authService.logout(readRefreshToken(req));
  clearRefreshCookie(res);
  return ApiResponse.ok(res, null, 'Logged out successfully');
});

/** POST /auth/forgot-password: emails a reset link (same response whether or not the email exists). */
export const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(req.body.email);
  return ApiResponse.ok(res, null, 'If an account with that email exists, a password reset link has been sent');
});

/** POST /auth/reset-password: sets a new password from a reset token and signs out all sessions. */
export const resetPassword = asyncHandler(async (req, res) => {
  await authService.resetPassword(req.body);
  clearRefreshCookie(res);
  return ApiResponse.ok(res, null, 'Password has been reset. Please log in with your new password');
});

/** POST /auth/verify-email: marks the email as verified using the emailed token. */
export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await authService.verifyEmail(req.body.token);
  return ApiResponse.ok(res, { user }, 'Email verified successfully');
});

/** POST /auth/resend-verification: sends a new verification email if the account is unverified. */
export const resendVerification = asyncHandler(async (req, res) => {
  await authService.resendVerification(req.body.email);
  return ApiResponse.ok(res, null, 'If the account exists and is unverified, a verification email has been sent');
});

/** GET /auth/me: returns the logged-in user's profile. */
export const getMe = asyncHandler(async (req, res) => ApiResponse.ok(res, { user: req.user }, 'Profile retrieved successfully'));

/** PATCH /auth/me: updates the logged-in user's profile. */
export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user, req.body);
  return ApiResponse.ok(res, { user }, 'Profile updated successfully');
});

/** PATCH /auth/me/avatar: uploads and replaces the user's avatar. */
export const updateAvatar = asyncHandler(async (req, res) => {
  const user = await authService.updateAvatar(req.user, req.file);
  return ApiResponse.ok(res, { user }, 'Avatar updated successfully');
});

/** PATCH /auth/change-password: changes the password, signs out other sessions, returns new tokens. */
export const changePassword = asyncHandler(async (req, res) => {
  const tokens = await authService.changePassword(req.user._id, req.body, requestContext(req));
  setRefreshCookie(res, tokens);
  return ApiResponse.send(res, {
    statusCode: HTTP_STATUS.OK,
    message: 'Password changed successfully. Other sessions have been signed out',
    data: authPayload(req.user, tokens),
  });
});
