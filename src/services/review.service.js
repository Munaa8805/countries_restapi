import { ROLES } from '../constants/index.js';
import { Product } from '../models/product.model.js';
import { Review } from '../models/review.model.js';
import { ApiError } from '../utils/ApiError.js';
import { paginate } from '../utils/query.js';
import { getProductById } from './product.service.js';

// Only public details of the reviewer; reviews are readable without an account.
const REVIEWER = { path: 'user', select: 'name avatar' };

/**
 * Recalculates a product's rating summary from its reviews.
 * @param {any} productId - Product ObjectId.
 */
async function refreshRating(productId) {
  // Average and number of reviews; undefined when there are none.
  const [summary] = await Review.aggregate([
    { $match: { product: productId } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    { ratingAverage: Math.round((summary?.average ?? 0) * 10) / 10, ratingCount: summary?.count ?? 0 },
  );
}

/**
 * Lists a product's reviews, newest first.
 * @param {string} productId
 * @param {{page: number, limit: number}} query
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listReviews(productId, { page, limit }) {
  // Product being viewed (throws 404 if missing).
  const product = await getProductById(productId);
  return paginate(Review, { product: product._id }, { page, limit, sort: { createdAt: -1, _id: 1 }, populate: REVIEWER });
}

/**
 * Adds the user's review of a product (one per user) and updates the rating.
 * @param {string} productId
 * @param {{rating: number, comment?: string}} data
 * @param {any} userId
 * @returns {Promise<object>} The new review.
 */
export async function createReview(productId, data, userId) {
  // Product being reviewed (throws 404 if missing).
  const product = await getProductById(productId);
  if (await Review.exists({ product: product._id, user: userId })) {
    throw ApiError.conflict('You have already reviewed this product');
  }
  // The stored review.
  const review = await Review.create({ ...data, product: product._id, user: userId });
  await refreshRating(product._id);
  return review.populate(REVIEWER);
}

/**
 * Deletes a review. Users can delete their own; admins and managers any.
 * @param {string} productId
 * @param {string} reviewId
 * @param {object} actor - The user making the request.
 */
export async function deleteReview(productId, reviewId, actor) {
  // The review, or null if it does not belong to this product.
  const review = await Review.findOne({ _id: reviewId, product: productId });
  if (!review) throw ApiError.notFound('Review not found');
  if (actor.role === ROLES.USER && !review.user.equals(actor._id)) throw ApiError.forbidden();
  await review.deleteOne();
  await refreshRating(review.product);
}
