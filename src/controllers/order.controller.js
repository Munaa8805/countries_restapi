import * as orderService from '../services/order.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** POST /orders: places an order for everything in the cart. */
export const createOrder = asyncHandler(async (req, res) => {
  const order = await orderService.createOrder(req.user._id, req.body);
  return ApiResponse.created(res, order, 'Order placed successfully');
});

/** GET /orders: own orders, or all orders for admins and managers. */
export const listOrders = asyncHandler(async (req, res) => {
  const { items, pagination } = await orderService.listOrders(req.user, req.validated.query);
  return ApiResponse.ok(res, items, 'Orders retrieved successfully', pagination);
});

/** GET /orders/:id: one order. */
export const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getOrder(req.validated.params.id, req.user);
  return ApiResponse.ok(res, order, 'Order retrieved successfully');
});

/** POST /orders/:id/cancel: cancels an order that has not shipped. */
export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancelOrder(req.validated.params.id, req.user);
  return ApiResponse.ok(res, order, 'Order cancelled');
});

/** PATCH /orders/:id/status: moves an order along (admin, manager). */
export const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateOrderStatus(req.validated.params.id, req.body.status, req.user);
  return ApiResponse.ok(res, order, 'Order status updated');
});
