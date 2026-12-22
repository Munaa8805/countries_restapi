/**
 * Removes keys that start with "$" or contain "." from request bodies and params,
 * blocking MongoDB operator injection such as { "email": { "$ne": null } }.
 * (Query strings use Express's simple parser, which cannot produce nested objects.)
 * @param {any} value - Value to clean; objects are modified in place.
 * @returns {any} The cleaned value.
 */
function stripDangerousKeys(value) {
  if (Array.isArray(value)) return value.map(stripDangerousKeys);
  if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) delete value[key];
      else value[key] = stripDangerousKeys(value[key]);
    }
  }
  return value;
}

/**
 * Express middleware that strips dangerous keys from req.body and req.params.
 */
export const sanitizeRequest = (req, _res, next) => {
  if (req.body) stripDangerousKeys(req.body);
  if (req.params) stripDangerousKeys(req.params);
  next();
};
