import { z } from 'zod';
import { booleanQuery, categoryName, idParamSchema, nonEmpty, objectId, paginationQuery } from './common.validator.js';

// An amount with at most two decimals.
const money = z
  .number()
  .min(0)
  .max(1_000_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, 'Must have at most 2 decimals');

// Validation rules for every editable product field (mirrors the Product model).
const productFields = {
  name: z.string().trim().min(2).max(150),
  sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,40}$/, 'sku may only contain letters, digits and dashes (3-40)'),
  brand: z.string().trim().max(80).optional(),
  // Category by name, by id, or both when they match; the service fills in the other one.
  category: categoryName.optional(),
  categoryId: objectId.optional(),
  description: z.string().trim().max(5000).optional(),
  price: money,
  compareAtPrice: money.nullable().optional(),
  stock: z.number().int().min(0).optional(),
  shipsToday: z.boolean().optional(),
  specifications: z
    .array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(200) }))
    .max(50)
    .optional(),
};

// Complete product body.
const fullProduct = z.object(productFields);

/** Fields clients may sort the product list by. */
export const SORTABLE_PRODUCT_FIELDS = ['name', 'price', 'stock', 'ratingAverage', 'ratingCount', 'createdAt', 'updatedAt'];

/** Fields clients may request with `?fields=`. */
export const SELECTABLE_PRODUCT_FIELDS = [
  ...Object.keys(productFields),
  'images',
  'ratingAverage',
  'ratingCount',
  'createdAt',
  'updatedAt',
];

/** GET /products: pagination, field selection and filters. */
export const listProductsSchema = {
  query: z
    .object({
      ...paginationQuery,
      fields: z.string().trim().max(300).optional(),
      category: categoryName.optional(),
      categoryId: objectId.optional(),
      // Product id: list the other products in its category.
      sameCategoryAs: objectId.optional(),
      brand: z.string().trim().max(80).optional(),
      priceMin: z.coerce.number().min(0).optional(),
      priceMax: z.coerce.number().min(0).optional(),
      ratingMin: z.coerce.number().min(0).max(5).optional(),
      inStock: booleanQuery.optional(),
      onSale: booleanQuery.optional(),
    })
    .refine((q) => q.priceMin === undefined || q.priceMax === undefined || q.priceMin <= q.priceMax, {
      message: 'priceMin must be less than or equal to priceMax',
      path: ['priceMin'],
    })
    .refine((q) => [q.category, q.categoryId, q.sameCategoryAs].filter(Boolean).length <= 1, {
      message: 'Use only one of category, categoryId and sameCategoryAs',
      path: ['category'],
    }),
};

/** Routes with a product `:id` param. */
export const productIdSchema = { params: idParamSchema };

/** POST /products: a complete product. */
export const createProductSchema = {
  body: fullProduct.refine((product) => product.category || product.categoryId, {
    message: 'category or categoryId is required',
    path: ['category'],
  }),
};

/** PATCH /products/:id: any subset of fields (at least one). */
export const updateProductSchema = { params: idParamSchema, body: nonEmpty(fullProduct.partial()) };

/** DELETE /products/:id/images/:imageId. */
export const productImageSchema = { params: z.object({ id: objectId, imageId: objectId }) };

/** GET /products/:id/reviews. */
export const listReviewsSchema = {
  params: idParamSchema,
  query: z.object({ page: paginationQuery.page, limit: paginationQuery.limit }),
};

/** POST /products/:id/reviews. */
export const createReviewSchema = {
  params: idParamSchema,
  body: z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(2000).optional() }),
};

/** DELETE /products/:id/reviews/:reviewId. */
export const reviewIdSchema = { params: z.object({ id: objectId, reviewId: objectId }) };
