import { readFileSync } from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/environment.js';
import { connectDatabase } from './config/database.js';
import { openApiSpec } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import { sanitizeRequest } from './middleware/sanitize.middleware.js';
import routes from './routes/index.js';
import { storageProviderName } from './services/storage/index.js';
import { ApiError } from './utils/ApiError.js';
import { httpLogStream } from './utils/logger.js';

// Documentation page, read once at startup. The URL relative to this module lets
// Vercel's bundler see the file and include it in the deployment.
const docsPage = readFileSync(new URL('./docs/index.html', import.meta.url), 'utf8');

/**
 * Builds the Express application with security, parsing, docs, routes and
 * error handling middleware. Kept separate from server.js so tests can use it
 * without opening a port.
 * @returns {import('express').Express} The configured app.
 */
export function createApp() {
  // The Express application instance being configured.
  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      /**
       * Decides whether a request's Origin may access the API.
       * @param {string|undefined} origin - The request's Origin header.
       * @param {Function} callback - Called with (error, allowed).
       */
      origin: (origin, callback) => {
        // Allow non-browser clients (mobile apps, curl) that send no Origin header.
        if (!origin || config.cors.origins.includes(origin)) return callback(null, true);
        return callback(ApiError.forbidden(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
    }),
  );

  // HTTP request logging (disabled during tests).
  if (!config.isTest) app.use(morgan(config.isProduction ? 'combined' : 'dev', { stream: httpLogStream }));

  // Body parsers with a size cap, cookie parsing and Mongo operator stripping.
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(sanitizeRequest);

  // Serve uploaded files from disk when the local storage provider is active.
  if (storageProviderName === 'local') {
    app.use('/uploads', express.static(path.resolve(config.upload.dir), { maxAge: '7d', dotfiles: 'deny' }));
  }

  // OpenAPI spec as raw JSON, plus the human-readable documentation page.
  app.get('/api-docs.json', (_req, res) => res.json(openApiSpec));
  app.get('/api-docs', (_req, res) => res.type('html').send(docsPage));
  // The root URL has no API of its own, so send visitors to the documentation.
  app.get('/', (_req, res) => res.redirect('/api-docs'));

  // All versioned API routes, behind the general rate limiter.
  app.use(config.apiPrefix, apiLimiter, routes);

  // 404 for unknown routes, then the central error handler (must be last).
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

// App instance and MongoDB connection shared by every request in a Vercel function instance.
let vercelApp;
let databaseReady;

/**
 * Vercel entry point (Vercel uses this file's default export as the function).
 * Creates the app and opens the database connection on the first request, then
 * reuses both. Nothing runs at import time, so tests and src/server.js are unaffected.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export default async function vercelHandler(req, res) {
  vercelApp ??= createApp();
  databaseReady ??= connectDatabase().catch((error) => {
    // Allow the next request to retry instead of caching the failure.
    databaseReady = undefined;
    throw error;
  });
  try {
    await databaseReady;
  } catch {
    // The /health route reports the database as down; other routes fail via Mongoose.
  }
  return vercelApp(req, res);
}
