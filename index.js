/**
 * Vercel entry point. Vercel runs the Express app as a serverless function,
 * so instead of calling app.listen() (see src/server.js for local use) this
 * file exports the app. The database connection is opened once per function
 * instance; Mongoose buffers queries until it is ready.
 */
import { connectDatabase } from './src/config/database.js';
import { createApp } from './src/app.js';
import { logger } from './src/utils/logger.js';

connectDatabase().catch((error) => logger.error(`Failed to connect to MongoDB: ${error.message}`));

// The Express app that Vercel serves.
const app = createApp();

export default app;
