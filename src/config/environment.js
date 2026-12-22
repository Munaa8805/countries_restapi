import dotenv from 'dotenv';
import { z } from 'zod';

// Load variables from .env into process.env (silently if the file is missing).
dotenv.config({ quiet: true });

// Treat empty values in .env (e.g. `PUBLIC_URL=`) as unset so defaults apply.
const rawEnv = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ''));

// Zod type for "true"/"false" env strings, parsed into a boolean (default false).
const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

// Schema describing, validating and defaulting every supported environment variable.
const envSchema = z.object({
  // Runtime mode and HTTP server settings.
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  API_PREFIX: z.string().default('/api/v1'),
  PUBLIC_URL: z.url().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  // Database connection string.
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/country_restapi'),

  // JWT signing secrets and lifetimes.
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // bcrypt cost factor for password hashing.
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  // Allowed frontend origin(s) (comma-separated) and refresh cookie SameSite policy.
  CLIENT_URL: z.string().default('http://localhost:5173'),
  COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('lax'),

  // Rate limiting window and request caps.
  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().positive().default(15),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),

  // Image storage: Cloudinary credentials, or a local folder as fallback, plus upload limits.
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('country-restapi'),
  UPLOAD_DIR: z.string().default('uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(5),
  MAX_FILES_PER_UPLOAD: z.coerce.number().int().positive().default(5),

  // Account verification and password reset behaviour.
  REQUIRE_EMAIL_VERIFICATION: booleanString,
  PASSWORD_RESET_EXPIRES_MINUTES: z.coerce.number().int().positive().default(30),
  EMAIL_VERIFICATION_EXPIRES_HOURS: z.coerce.number().int().positive().default(24),

  // Outgoing email (SMTP); email is logged instead of sent when SMTP_HOST is empty.
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanString,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('Country API <no-reply@example.com>'),

  // Minimum log level written by the logger.
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
});

// Result of validating the environment (success flag plus data or error).
const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  // One line per invalid variable, e.g. "  - PORT: Expected number".
  const details = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
  // The logger depends on this module, so report directly and stop.
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

// Validated, typed and defaulted environment variables.
const env = parsed.data;

/**
 * Immutable application configuration derived from the environment.
 * Import this instead of reading process.env directly.
 */
export const config = Object.freeze({
  // Runtime mode and convenience flags.
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  isDevelopment: env.NODE_ENV === 'development',
  // HTTP server settings.
  port: env.PORT,
  apiPrefix: env.API_PREFIX,
  publicUrl: env.PUBLIC_URL ?? `http://localhost:${env.PORT}`,
  trustProxy: env.TRUST_PROXY,
  logLevel: env.LOG_LEVEL,

  // MongoDB connection.
  mongo: { uri: env.MONGODB_URI },

  // JWT secrets and expiry durations.
  jwt: {
    accessSecret: env.JWT_ACCESS_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshSecret: env.JWT_REFRESH_SECRET,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  },

  // bcrypt cost factor.
  bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,

  // List of origins allowed by CORS.
  cors: {
    origins: env.CLIENT_URL.split(',').map((origin) => origin.trim()).filter(Boolean),
  },

  // Refresh token cookie options.
  cookie: {
    sameSite: env.COOKIE_SAME_SITE,
    // SameSite=None requires Secure; otherwise secure in production only.
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
  },

  // Rate limiter settings (window in milliseconds).
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    max: env.RATE_LIMIT_MAX,
    authMax: env.AUTH_RATE_LIMIT_MAX,
  },

  // Cloudinary credentials; enabled only when all three are set.
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER,
    enabled: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
  },

  // Upload limits and local upload directory.
  upload: {
    dir: env.UPLOAD_DIR,
    maxFileSizeBytes: Math.round(env.MAX_FILE_SIZE_MB * 1024 * 1024),
    maxFiles: env.MAX_FILES_PER_UPLOAD,
  },

  // Authentication flow settings (durations in milliseconds).
  auth: {
    requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
    passwordResetExpiresMs: env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000,
    emailVerificationExpiresMs: env.EMAIL_VERIFICATION_EXPIRES_HOURS * 60 * 60 * 1000,
  },

  // SMTP settings; enabled only when a host is configured.
  email: {
    enabled: Boolean(env.SMTP_HOST),
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.EMAIL_FROM,
  },
});
