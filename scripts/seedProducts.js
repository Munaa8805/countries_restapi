/**
 * Adds the sample products from data/products.json and the categories from
 * data/categories.json, and creates the store's indexes.
 * Safe to re-run: products whose sku already exists keep their prices, stock and
 * images. Only products without any image get the ones from the file.
 *
 * Usage: npm run seed:products
 */
import fs from 'node:fs/promises';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { Card } from '../src/models/card.model.js';
import { Cart } from '../src/models/cart.model.js';
import { Favorite } from '../src/models/favorite.model.js';
import { Order } from '../src/models/order.model.js';
import { Product } from '../src/models/product.model.js';
import { Review } from '../src/models/review.model.js';
import { logger } from '../src/utils/logger.js';
import { addCategories } from './lib/addCategories.js';

/** Connects, creates indexes (not automatic in production), then adds missing products and categories. */
async function seed() {
  await connectDatabase();
  await Promise.all([Product, Review, Favorite, Cart, Card, Order].map((model) => model.createIndexes()));

  // Sample products from the data file.
  const products = JSON.parse(await fs.readFile(new URL('../data/products.json', import.meta.url), 'utf8'));
  // Number of products added by this run.
  let added = 0;
  // Number of existing products that were given images.
  let illustrated = 0;
  for (const product of products) {
    // Product from an earlier run, if any.
    const existing = await Product.findOne({ sku: product.sku });
    if (existing) {
      if (!existing.images.length && product.images?.length) {
        existing.images = product.images;
        await existing.save();
        illustrated += 1;
      }
      continue;
    }
    await Product.create(product);
    added += 1;
  }
  logger.info(`Products: ${added} added, ${products.length - added} already existed (${illustrated} given images)`);

  await addCategories();
}

seed()
  .catch((error) => {
    logger.error(error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
