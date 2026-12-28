/**
 * Adds the categories from data/categories.json. Safe to re-run: existing
 * categories are not changed.
 *
 * Usage: npm run seed:categories
 */
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { logger } from '../src/utils/logger.js';
import { addCategories } from './lib/addCategories.js';

connectDatabase()
  .then(addCategories)
  .catch((error) => {
    logger.error(error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
