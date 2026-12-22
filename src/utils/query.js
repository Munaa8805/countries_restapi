import { PAGINATION } from '../constants/index.js';

/**
 * Escapes regex special characters so user input matches literally.
 * @param {string} value - Raw user input.
 * @returns {string} Escaped string.
 */
export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Case-insensitive "contains" matcher that is safe from regex injection.
 * @param {string} value - Text to search for.
 * @returns {RegExp}
 */
export const containsRegex = (value) => new RegExp(escapeRegex(value), 'i');

/**
 * Turns "-population,name" into { population: -1, name: 1 }, keeping only allowed fields.
 * @param {string|undefined} sort - Comma-separated sort spec from the query string.
 * @param {string[]} allowedFields - Fields that may be sorted on.
 * @param {object} [fallback] - Sort used when nothing valid was requested.
 * @returns {object} Mongo sort object.
 */
export function parseSort(sort, allowedFields, fallback = { createdAt: -1 }) {
  if (!sort) return fallback;
  // Accumulated sort spec: field name -> 1 (asc) or -1 (desc).
  const result = {};
  for (const raw of sort.split(',')) {
    // Field name without its leading +/- direction marker.
    const field = raw.trim().replace(/^[-+]/, '');
    if (allowedFields.includes(field)) result[field] = raw.trim().startsWith('-') ? -1 : 1;
  }
  // _id is added as a tie-breaker so pages are stable.
  return Object.keys(result).length ? { ...result, _id: 1 } : fallback;
}

/**
 * Turns "name,capital" into "name capital", keeping only allowed fields.
 * @param {string|undefined} fields - Comma-separated field list from the query string.
 * @param {string[]} allowedFields - Fields that may be selected.
 * @returns {string|undefined} Mongoose projection string, or undefined for all fields.
 */
export function parseFields(fields, allowedFields) {
  if (!fields) return undefined;
  // Requested fields that are on the allow-list.
  const selected = fields
    .split(',')
    .map((field) => field.trim())
    .filter((field) => allowedFields.includes(field));
  return selected.length ? selected.join(' ') : undefined;
}

/**
 * Runs a paginated find + count and returns { items, pagination }.
 * @param {import('mongoose').Model} model - Model to query.
 * @param {object} filter - Mongo filter.
 * @param {{page?: number, limit?: number, sort?: object, select?: string, populate?: any}} [options]
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function paginate(model, filter, { page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT, sort, select, populate } = {}) {
  // Number of documents to skip to reach the requested page.
  const skip = (page - 1) * limit;
  // The page query, extended below with projection/population when requested.
  let query = model.find(filter).sort(sort).skip(skip).limit(limit);
  if (select) query = query.select(select);
  if (populate) query = query.populate(populate);

  // Fetch the page and the total match count in parallel.
  const [items, total] = await Promise.all([query.exec(), model.countDocuments(filter)]);
  // Total number of pages (0 when nothing matched).
  const totalPages = Math.ceil(total / limit) || 0;

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}
