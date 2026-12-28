/**
 * Deletes EVERY product in the database, with all reviews, favorites and cart
 * items. Categories, users, saved cards and orders are kept. Image files are kept
 * too, because data/products.json links to them.
 *
 * Usage: npm run delete:products            (only shows what would be deleted)
 *        npm run delete:products -- --yes   (deletes)
 */
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { Cart } from '../src/models/cart.model.js';
import { Favorite } from '../src/models/favorite.model.js';
import { Product } from '../src/models/product.model.js';
import { Review } from '../src/models/review.model.js';
import { logger } from '../src/utils/logger.js';

/** Counts what would be deleted, then deletes it when --yes was given. */
async function deleteProducts() {
  await connectDatabase();
  // Carts with at least one item.
  const filledCarts = { 'items.0': mongoose.trusted({ $exists: true }) };
  const [products, reviews, favorites, carts] = await Promise.all([
    Product.countDocuments(),
    Review.countDocuments(),
    Favorite.countDocuments(),
    Cart.countDocuments(filledCarts),
  ]);
  const summary = `${products} products, ${reviews} reviews, ${favorites} favorites, items in ${carts} carts`;

  if (!process.argv.includes('--yes')) {
    logger.warn(`Nothing deleted. This would delete from "${mongoose.connection.name}": ${summary}`);
    logger.warn('To delete them, run: npm run delete:products -- --yes');
    return;
  }

  await Product.deleteMany();
  await Promise.all([
    Review.deleteMany(),
    Favorite.deleteMany(),
    Cart.updateMany(filledCarts, { $set: { items: [] }, $inc: { __v: 1 } }),
  ]);
  logger.info(`Deleted from "${mongoose.connection.name}": ${summary}`);
}

deleteProducts()
  .catch((error) => {
    logger.error(error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
