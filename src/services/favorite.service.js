import { Favorite } from '../models/favorite.model.js';
import { paginate } from '../utils/query.js';
import { getProductById } from './product.service.js';

/**
 * Lists the user's favorite products, most recently added first.
 * @param {any} userId
 * @param {{page: number, limit: number}} query
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listFavorites(userId, { page, limit }) {
  const { items, pagination } = await paginate(
    Favorite,
    { user: userId },
    { page, limit, sort: { createdAt: -1, _id: 1 }, populate: 'product' },
  );
  return { items: items.map((favorite) => favorite.product).filter(Boolean), pagination };
}

/**
 * Marks a product as a favorite. Repeating the call changes nothing.
 * @param {any} userId
 * @param {string} productId
 */
export async function addFavorite(userId, productId) {
  // Product to add (throws 404 if missing).
  const product = await getProductById(productId);
  await Favorite.updateOne({ user: userId, product: product._id }, {}, { upsert: true });
}

/**
 * Removes a product from the user's favorites (no error if it was not one).
 * @param {any} userId
 * @param {string} productId
 */
export async function removeFavorite(userId, productId) {
  await Favorite.deleteOne({ user: userId, product: productId });
}
