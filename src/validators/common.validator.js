import { z } from 'zod';
import { PAGINATION } from '../constants/index.js';

/** A 24-character hex MongoDB ObjectId string. */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Route params containing a single `:id`. */
export const idParamSchema = z.object({ id: objectId });

/** Query-string boolean: "true"/"false" parsed into a real boolean. */
export const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

/** Shared query fields for paginated list endpoints (page, limit, sort, search). */
export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(PAGINATION.DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).default(PAGINATION.DEFAULT_LIMIT),
  sort: z.string().trim().max(200).optional(),
  search: z.string().trim().min(1).max(100).optional(),
};

/** Email address, trimmed and lowercased before validation. */
export const email = z.string().trim().toLowerCase().pipe(z.email('Email is invalid').max(254));

/** bcrypt only uses the first 72 bytes, so cap the length there. */
export const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

/** Name of a product category. */
export const categoryName = z.string().trim().min(2).max(50);

/** A person's display name (2-80 characters). */
export const personName = z.string().trim().min(2).max(80);

/** Phone number: optional leading +, 7-15 digits, with spaces, dots, dashes or brackets allowed between them. */
export const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^\+?[\d\s().-]+$/, 'Phone number is invalid')
  .refine((value) => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Phone number must have 7 to 15 digits');

/** Postal address. State and zip code are optional because not every country uses them. */
export const address = z.object({
  streetAddress: z.string().trim().min(3).max(200),
  aptSuite: z.string().trim().max(50).optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().max(100).optional(),
  zipCode: z.string().trim().max(20).optional(),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'country must be an ISO 3166-1 alpha-2 code'),
});

/**
 * Wraps an object schema so that an empty object is rejected (for PATCH bodies).
 * @param {import('zod').ZodObject} schema - Object schema to wrap.
 * @returns {import('zod').ZodType}
 */
export const nonEmpty = (schema) =>
  schema.refine((value) => Object.keys(value).length > 0, { message: 'At least one field must be provided' });
