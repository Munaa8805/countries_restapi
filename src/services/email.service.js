import nodemailer from 'nodemailer';
import { config } from '../config/environment.js';
import { logger } from '../utils/logger.js';

// SMTP transport, or null when SMTP is not configured.
const transporter = config.email.enabled
  ? nodemailer.createTransport({
      host: config.email.host,
      port: config.email.port,
      secure: config.email.secure,
      auth: config.email.user ? { user: config.email.user, pass: config.email.pass } : undefined,
    })
  : null;

/**
 * Sends an email through SMTP when configured. Without SMTP (local development),
 * the message is logged instead so the links can still be used.
 * @param {{to: string, subject: string, text: string}} message
 */
export async function sendEmail({ to, subject, text }) {
  if (!transporter) {
    logger.info(`[email disabled] To: ${to} | ${subject}\n${text}`);
    return;
  }
  await transporter.sendMail({ from: config.email.from, to, subject, text });
}

/**
 * Base URL of the frontend used in emailed links (first CORS origin, else the API URL).
 * @returns {string}
 */
const clientUrl = () => config.cors.origins[0] ?? config.publicUrl;

/**
 * Emails a password reset link.
 * @param {{email: string, name: string}} user
 * @param {string} token - Raw reset token.
 */
export const sendPasswordResetEmail = (user, token) =>
  sendEmail({
    to: user.email,
    subject: 'Reset your password',
    text: `Hi ${user.name},\n\nReset your password using this link (valid for ${Math.round(
      config.auth.passwordResetExpiresMs / 60000,
    )} minutes):\n${clientUrl()}/reset-password?token=${token}\n\nIf you did not request this, you can ignore this email.`,
  });

/**
 * Emails an email-verification link.
 * @param {{email: string, name: string}} user
 * @param {string} token - Raw verification token.
 */
export const sendVerificationEmail = (user, token) =>
  sendEmail({
    to: user.email,
    subject: 'Verify your email address',
    text: `Hi ${user.name},\n\nPlease verify your email address:\n${clientUrl()}/verify-email?token=${token}`,
  });
