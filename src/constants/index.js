/** User roles, from most to least privileged. */
export const ROLES = Object.freeze({
  ADMIN: 'admin',
  MANAGER: 'manager',
  USER: 'user',
});

/** All role values as an array, for schema enums. */
export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

/** Allowed values for a country's `region` field. */
export const REGIONS = Object.freeze(['Africa', 'Americas', 'Antarctic', 'Asia', 'Europe', 'Oceania']);

/** Allowed values for a country's `continents` field. */
export const CONTINENTS = Object.freeze([
  'Africa',
  'Antarctica',
  'Asia',
  'Europe',
  'North America',
  'Oceania',
  'South America',
]);

/** Default and maximum values for paginated list endpoints. */
export const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
});

/** MIME types accepted for image uploads. */
export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/** Name of the httpOnly cookie that holds the refresh token. */
export const REFRESH_TOKEN_COOKIE = 'refreshToken';

/** HTTP status codes used by the API. */
export const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
});

/** Allowed values for a product's `category` field. */
export const PRODUCT_CATEGORIES = Object.freeze([
  'Audio',
  'Phones',
  'Laptops',
  'Tablets',
  'Wearables',
  'Cameras',
  'Gaming',
  'Smart Home',
  'Accessories',
]);

/** Currency of every store price (ISO 4217). */
export const STORE_CURRENCY = 'USD';

/** Largest quantity of one product allowed in a cart. */
export const MAX_CART_QUANTITY = 99;

/** Order lifecycle states. */
export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
});

/** All order status values as an array, for schema enums. */
export const ORDER_STATUS_VALUES = Object.freeze(Object.values(ORDER_STATUS));

/** Statuses each order status may move to. */
export const ORDER_TRANSITIONS = Object.freeze({
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
});

/** Allowed values for a saved card's `brand` field. */
export const CARD_BRANDS = Object.freeze(['visa', 'mastercard', 'amex', 'discover']);

/** Most cards one user can save. */
export const MAX_SAVED_CARDS = 10;
