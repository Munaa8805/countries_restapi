import mongoose from 'mongoose';
import { ORDER_STATUS, ORDER_TRANSITIONS, ROLES } from '../constants/index.js';
import { Cart } from '../models/cart.model.js';
import { Order } from '../models/order.model.js';
import { Product } from '../models/product.model.js';
import { ApiError } from '../utils/ApiError.js';
import { lineTotal, sumMoney } from '../utils/money.js';
import { paginate } from '../utils/query.js';

/**
 * Puts units back in stock.
 * @param {Array<{product: any, quantity: number}>} items
 */
async function restock(items) {
  await Promise.all(items.map((item) => Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } })));
}

/**
 * Takes units out of stock, only if enough are left, and returns the order line.
 * Checking and decrementing in one operation means two customers can never buy
 * the same last unit.
 * @param {{product: any, quantity: number}} item - Cart line.
 * @returns {Promise<object>} Order line with the product's current details.
 */
async function reserve({ product: productId, quantity }) {
  // The product after the decrement, or null when missing or short of stock.
  const product = await Product.findOneAndUpdate(
    { _id: productId, stock: mongoose.trusted({ $gte: quantity }) },
    { $inc: { stock: -quantity } },
    { returnDocument: 'after' },
  );
  if (!product) {
    // Looked up again only to explain the failure.
    const current = await Product.findById(productId);
    throw ApiError.conflict(
      current ? `Only ${current.stock} of ${current.name} in stock` : 'A product in your cart is no longer sold',
    );
  }
  return {
    product: product._id,
    name: product.name,
    sku: product.sku,
    image: product.images[0]?.url,
    price: product.price,
    quantity,
    lineTotal: lineTotal(product.price, quantity),
  };
}

/**
 * Checkout: turns the user's cart into an order. Every step is a single atomic
 * update that is undone on failure, rather than a transaction, because
 * transactions need a replica set and local MongoDB usually is not one.
 * @param {any} userId
 * @param {{shippingAddress: object}} data
 * @returns {Promise<object>} The new order.
 */
export async function createOrder(userId, { shippingAddress }) {
  // Empty the cart first and keep its old contents, so a double click cannot order twice.
  const cart = await Cart.findOneAndUpdate(
    { user: userId, 'items.0': mongoose.trusted({ $exists: true }) },
    { $set: { items: [] }, $inc: { __v: 1 } },
    { returnDocument: 'before' },
  );
  if (!cart) throw ApiError.badRequest('Your cart is empty');

  // Order lines whose stock has been taken so far.
  const reserved = [];
  try {
    for (const item of cart.items) reserved.push(await reserve(item));
    return await Order.create({
      user: userId,
      items: reserved,
      shippingAddress,
      total: sumMoney(reserved.map((item) => item.lineTotal)),
    });
  } catch (error) {
    await restock(reserved);
    // Give the cart back, unless the user has already started a new one.
    await Cart.updateOne(
      { user: userId, items: mongoose.trusted({ $size: 0 }) },
      { $set: { items: cart.items }, $inc: { __v: 1 } },
    );
    throw error;
  }
}

/**
 * Lists orders, newest first. Customers see their own; admins and managers see all.
 * @param {object} actor - The user making the request.
 * @param {{page: number, limit: number, status?: string}} query
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listOrders(actor, { page, limit, status }) {
  // Mongo filter built from the actor's role and the provided params.
  const filter = {};
  if (actor.role === ROLES.USER) filter.user = actor._id;
  if (status) filter.status = status;
  return paginate(Order, filter, { page, limit, sort: { createdAt: -1, _id: 1 } });
}

/**
 * Loads an order the actor may see, or throws 404. Someone else's order is also
 * a 404, so order ids cannot be probed.
 * @param {string} id
 * @param {object} actor
 * @returns {Promise<object>} Order document.
 */
export async function getOrder(id, actor) {
  // The order, or null if not found.
  const order = await Order.findById(id);
  if (!order || (actor.role === ROLES.USER && !order.user.equals(actor._id))) throw ApiError.notFound('Order not found');
  return order;
}

/**
 * Moves an order to a new status; cancelling puts its items back in stock.
 * @param {object} order - Order document.
 * @param {string} status - New status.
 * @returns {Promise<object>} The updated order.
 */
async function changeStatus(order, status) {
  if (!ORDER_TRANSITIONS[order.status].includes(status)) {
    throw ApiError.conflict(`An order that is ${order.status} cannot become ${status}`);
  }
  // Matching the old status makes sure only one of two simultaneous changes wins (and restocks).
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { status },
    { returnDocument: 'after' },
  );
  if (!updated) throw ApiError.conflict('The order was just changed by someone else. Please try again');
  if (status === ORDER_STATUS.CANCELLED) await restock(updated.items);
  return updated;
}

/**
 * Changes an order's status (admin, manager).
 * @param {string} id
 * @param {string} status
 * @param {object} actor
 * @returns {Promise<object>} The updated order.
 */
export async function updateOrderStatus(id, status, actor) {
  return changeStatus(await getOrder(id, actor), status);
}

/**
 * Cancels an order that has not shipped yet.
 * @param {string} id
 * @param {object} actor
 * @returns {Promise<object>} The cancelled order.
 */
export async function cancelOrder(id, actor) {
  return changeStatus(await getOrder(id, actor), ORDER_STATUS.CANCELLED);
}
