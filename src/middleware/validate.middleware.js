import { ApiError } from '../utils/ApiError.js';

/**
 * Converts Zod issues into { field, message } entries, prefixing the field
 * path with where it came from (e.g. "body.email").
 * @param {'params'|'query'|'body'} location - Part of the request that was validated.
 * @param {import('zod').ZodIssue[]} issues - Zod validation issues.
 * @returns {Array<{field: string, message: string}>}
 */
const formatIssues = (location, issues) =>
  issues.map((issue) => ({
    field: [location, ...issue.path].join('.'),
    message: issue.message,
  }));

/**
 * Validates req.body / req.params / req.query against Zod schemas.
 * Parsed (coerced, trimmed, unknown-keys-stripped) values are stored on req.validated,
 * and req.body is replaced with the parsed body.
 * @param {{params?: import('zod').ZodType, query?: import('zod').ZodType, body?: import('zod').ZodType}} schemas
 * @returns {Function} Express middleware.
 */
export const validateRequest = (schemas) => (req, _res, next) => {
  // All validation errors across params, query and body.
  const errors = [];
  // Parsed values per request location.
  const validated = {};

  for (const location of ['params', 'query', 'body']) {
    // Zod schema for this location, if any.
    const schema = schemas[location];
    if (!schema) continue;
    // Raw input from the request for this location.
    let input = req[location] ?? {};
    // Forms often send empty fields (e.g. ?region=&search=); treat them as not provided.
    if (location === 'query') input = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== ''));
    // Zod parse result (success flag plus data or error).
    const result = schema.safeParse(input);
    if (result.success) validated[location] = result.data;
    else errors.push(...formatIssues(location, result.error.issues));
  }

  if (errors.length) return next(ApiError.validation(errors));

  req.validated = validated;
  if (validated.body) req.body = validated.body;
  return next();
};
