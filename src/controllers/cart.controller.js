import * as cartService from '../services/cart.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /cart: the current user's cart with live prices. */
export const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user._id);
  return ApiResponse.ok(res, cart, 'Cart retrieved successfully');
});

/** POST /cart/items: the "Add to Cart" button. */
export const addItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addItem(req.user._id, req.body);
  return ApiResponse.ok(res, cart, 'Added to cart');
});

/** PATCH /cart/items/:productId: sets a quantity. */
export const updateItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateItem(req.user._id, req.validated.params.productId, req.body.quantity);
  return ApiResponse.ok(res, cart, 'Cart updated');
});

/** DELETE /cart/items/:productId: removes a product. */
export const removeItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeItem(req.user._id, req.validated.params.productId);
  return ApiResponse.ok(res, cart, 'Removed from cart');
});

/** DELETE /cart: empties the cart. */
export const clearCart = asyncHandler(async (req, res) => {
  await cartService.clearCart(req.user._id);
  return ApiResponse.noContent(res);
});
