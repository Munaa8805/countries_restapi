import { z } from 'zod';
import { MAX_CART_QUANTITY, ORDER_STATUS_VALUES } from '../constants/index.js';
import { idParamSchema, objectId, paginationQuery } from './common.validator.js';

// How many of a product to put in the cart.
const quantity = z.number().int().min(1).max(MAX_CART_QUANTITY);

// Route params containing a `:productId`.
const productParam = z.object({ productId: objectId });

/** Cart and favorites routes with a `:productId` param. */
export const productParamSchema = { params: productParam };

/** POST /cart/items. */
export const addCartItemSchema = { body: z.object({ productId: objectId, quantity: quantity.default(1) }) };

/** PATCH /cart/items/:productId. */
export const updateCartItemSchema = { params: productParam, body: z.object({ quantity }) };

/** GET /favorites. */
export const listFavoritesSchema = { query: z.object({ page: paginationQuery.page, limit: paginationQuery.limit }) };

/** POST /orders: checkout; the items come from the cart. */
export const createOrderSchema = {
  body: z.object({
    shippingAddress: z.object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(5).max(30),
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(1).max(100),
      postalCode: z.string().trim().max(20).optional(),
      country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'country must be an ISO 3166-1 alpha-2 code'),
    }),
  }),
};

/** GET /orders. */
export const listOrdersSchema = {
  query: z.object({
    page: paginationQuery.page,
    limit: paginationQuery.limit,
    status: z.enum(ORDER_STATUS_VALUES).optional(),
  }),
};

/** Routes with an order `:id` param. */
export const orderIdSchema = { params: idParamSchema };

/** PATCH /orders/:id/status. */
export const updateOrderStatusSchema = { params: idParamSchema, body: z.object({ status: z.enum(ORDER_STATUS_VALUES) }) };
