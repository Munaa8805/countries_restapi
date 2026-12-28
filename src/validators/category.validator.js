import { z } from 'zod';
import { categoryName, idParamSchema, nonEmpty } from './common.validator.js';

// Complete category body.
const category = z.object({ name: categoryName, description: z.string().trim().max(500).optional() });

/** Routes with a category `:id` param. */
export const categoryIdSchema = { params: idParamSchema };

/** POST /categories. */
export const createCategorySchema = { body: category };

/** PATCH /categories/:id: any subset of fields (at least one). */
export const updateCategorySchema = { params: idParamSchema, body: nonEmpty(category.partial()) };
