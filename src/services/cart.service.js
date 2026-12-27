import { MAX_CART_QUANTITY, STORE_CURRENCY } from '../constants/index.js';
import { Cart } from '../models/cart.model.js';
import { ApiError } from '../utils/ApiError.js';
import { lineTotal, sumMoney } from '../utils/money.js';
import { getProductById } from './product.service.js';

// Product fields shown in the cart.
const CART_PRODUCT_FIELDS = 'name sku category price compareAtPrice stock shipsToday images';

/**
 * Loads the user's cart, or a new unsaved one.
 * @param {any} userId
 * @returns {Promise<object>} Cart document.
 */
async function loadCart(userId) {
  return (await Cart.findOne({ user: userId })) ?? new Cart({ user: userId });
}

/**
 * Builds the cart response with current prices and totals.
 * @param {object} cart - Cart document.
 * @returns {Promise<object>}
 */
async function present(cart) {
  await cart.populate('items.product', CART_PRODUCT_FIELDS);
  // Cart lines; products deleted from the store are left out.
  const items = cart.items
    .filter((item) => item.product)
    .map(({ product, quantity }) => ({
      product,
      quantity,
      lineTotal: lineTotal(product.price, quantity),
      // False when stock has dropped below the quantity since it was added.
      available: product.stock >= quantity,
    }));
  return {
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: sumMoney(items.map((item) => item.lineTotal)),
    currency: STORE_CURRENCY,
  };
}

/**
 * Throws when the wanted quantity cannot be bought.
 * @param {object} product
 * @param {number} quantity - Total quantity wanted in the cart.
 */
function assertQuantity(product, quantity) {
  if (quantity > MAX_CART_QUANTITY) throw ApiError.badRequest(`You can buy at most ${MAX_CART_QUANTITY} of a product`);
  if (quantity > product.stock) throw ApiError.conflict(`Only ${product.stock} of ${product.name} in stock`);
}

/**
 * Returns the user's cart.
 * @param {any} userId
 * @returns {Promise<object>}
 */
export async function getCart(userId) {
  return present(await loadCart(userId));
}

/**
 * Adds a product, or increases its quantity if it is already in the cart.
 * @param {any} userId
 * @param {{productId: string, quantity: number}} data
 * @returns {Promise<object>} The updated cart.
 */
export async function addItem(userId, { productId, quantity }) {
  const [product, cart] = await Promise.all([getProductById(productId), loadCart(userId)]);
  // Existing line for this product, if any.
  const item = cart.items.find((line) => line.product.equals(product._id));
  assertQuantity(product, (item?.quantity ?? 0) + quantity);

  if (item) item.quantity += quantity;
  else cart.items.push({ product: product._id, quantity });
  await cart.save();
  return present(cart);
}

/**
 * Sets the quantity of a product already in the cart.
 * @param {any} userId
 * @param {string} productId
 * @param {number} quantity
 * @returns {Promise<object>} The updated cart.
 */
export async function updateItem(userId, productId, quantity) {
  const [product, cart] = await Promise.all([getProductById(productId), loadCart(userId)]);
  // Line to change.
  const item = cart.items.find((line) => line.product.equals(product._id));
  if (!item) throw ApiError.notFound('Product is not in the cart');
  assertQuantity(product, quantity);

  item.quantity = quantity;
  await cart.save();
  return present(cart);
}

/**
 * Removes a product from the cart (no error if it was not there).
 * @param {any} userId
 * @param {string} productId
 * @returns {Promise<object>} The updated cart.
 */
export async function removeItem(userId, productId) {
  const cart = await loadCart(userId);
  cart.items = cart.items.filter((line) => !line.product.equals(productId));
  await cart.save();
  return present(cart);
}

/**
 * Empties the cart.
 * @param {any} userId
 */
export async function clearCart(userId) {
  await Cart.updateOne({ user: userId }, { $set: { items: [] }, $inc: { __v: 1 } });
}
