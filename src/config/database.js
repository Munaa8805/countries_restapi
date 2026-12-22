import mongoose from 'mongoose';
import { config } from './environment.js';
import { logger } from '../utils/logger.js';

// Reject unknown filter fields and strip `$`-prefixed operators from user-supplied filters.
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

// Log connection state changes so outages show up in the logs.
mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
mongoose.connection.on('error', (error) => logger.error(`MongoDB error: ${error.message}`));

/**
 * Connect to MongoDB (local or Atlas). The URI defaults to MONGODB_URI.
 * @param {string} [uri] - MongoDB connection string.
 * @returns {Promise<mongoose.Connection>} The open connection.
 */
export async function connectDatabase(uri = config.mongo.uri) {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    autoIndex: !config.isProduction,
  });
  logger.info(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  return mongoose.connection;
}

/**
 * Closes every Mongoose connection.
 * @returns {Promise<void>}
 */
export async function disconnectDatabase() {
  await mongoose.disconnect();
}
