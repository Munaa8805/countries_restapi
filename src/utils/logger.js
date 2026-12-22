import winston from 'winston';
import { config } from '../config/environment.js';

// Winston format helpers used to build the log output.
const { combine, timestamp, errors, json, colorize, printf } = winston.format;

// Human-readable single-line format for development: "HH:mm:ss level: message".
const devFormat = printf(({ level, message, timestamp: time, stack }) => `${time} ${level}: ${stack ?? message}`);

/**
 * Application logger. JSON in production, colourised text elsewhere,
 * and silent during tests.
 */
export const logger = winston.createLogger({
  level: config.logLevel,
  silent: config.isTest,
  format: config.isProduction
    ? combine(timestamp(), errors({ stack: true }), json())
    : combine(colorize(), timestamp({ format: 'HH:mm:ss' }), errors({ stack: true }), devFormat),
  transports: [new winston.transports.Console()],
});

/** Stream adapter so morgan writes HTTP logs through winston. */
export const httpLogStream = {
  /**
   * Called by morgan for every request log line.
   * @param {string} message - Formatted log line (with trailing newline).
   */
  write: (message) => logger.http(message.trim()),
};
