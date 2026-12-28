import { CARD_BRANDS, ORDER_STATUS_VALUES } from '../constants/index.js';
import { errorResponse, idParam, json, pageParams, ref, secured, success } from './helpers.js';

const string = { type: 'string' };
const number = { type: 'number' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const productIdParam = { ...idParam, name: 'productId' };
// List endpoints without text search.
const pagingOnly = pageParams.filter((param) => param.name !== 'search');
const authErrors = { 401: errorResponse('Unauthorized'), 422: errorResponse('ValidationError') };
const staffErrors = { ...authErrors, 403: errorResponse('Forbidden') };
const body = (schema, example) => ({ required: true, content: json(schema, example) });
const noContent = { description: 'Done, no content' };

const productExample = {
  name: 'Pulse ANC Headphones',
  sku: 'AUD-PULSE-ANC',
  brand: 'BuySmart',
  category: 'Audio',
  description: 'Hybrid active noise cancellation and 40mm custom neodymium drivers.',
  price: 199,
  compareAtPrice: 249,
  stock: 18,
  shipsToday: true,
  specifications: [
    { label: 'Battery Life', value: '38 hrs (ANC On)' },
    { label: 'Weight', value: '254 g' },
  ],
};

const addressExample = { fullName: 'Jane Doe', phone: '+1 555 0100', line1: '1 Main Street', city: 'Springfield', postalCode: '12345', country: 'US' };

const cardExample = { cardholderName: 'Jane Doe', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2030 };
const editableCardFields = {
  cardholderName: string,
  expMonth: { type: 'integer', minimum: 1, maximum: 12 },
  expYear: integer,
  isDefault: { type: 'boolean', enum: [true], description: 'Make this the default card' },
};

export const storeTags = [
  { name: 'Categories', description: 'Product categories' },
  { name: 'Products', description: 'Electronics catalogue, images and reviews' },
  { name: 'Cart', description: "The signed-in user's cart" },
  { name: 'Favorites', description: "The signed-in user's favorite products" },
  { name: 'Cards', description: "The signed-in user's saved cards, for display only. Never send the full card number or CVV" },
  { name: 'Orders', description: 'Checkout and order tracking' },
];

const categoryExample = { name: 'Drones', description: 'Camera drones and accessories' };

export const storeSchemas = {
  CategoryInput: {
    type: 'object',
    required: ['name'],
    properties: { name: { type: 'string', minLength: 2, maxLength: 50, description: 'Unique, ignoring case' }, description: { type: 'string', maxLength: 500 } },
    example: categoryExample,
  },
  Category: {
    type: 'object',
    properties: { _id: string, name: string, description: string, productCount: integer, createdAt: dateTime, updatedAt: dateTime },
  },
  CardInput: {
    type: 'object',
    additionalProperties: false,
    required: ['cardholderName', 'brand', 'last4', 'expMonth', 'expYear'],
    properties: { ...editableCardFields, brand: { type: 'string', enum: CARD_BRANDS }, last4: { type: 'string', pattern: '^\\d{4}$' } },
    example: cardExample,
  },
  Card: {
    type: 'object',
    properties: {
      _id: string,
      user: string,
      cardholderName: string,
      brand: { type: 'string', enum: CARD_BRANDS },
      last4: string,
      expMonth: integer,
      expYear: integer,
      isDefault: { type: 'boolean' },
      isExpired: { type: 'boolean' },
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  ProductInput: {
    type: 'object',
    required: ['name', 'sku', 'price'],
    properties: {
      name: string,
      sku: { type: 'string', pattern: '^[A-Z0-9-]{3,40}$', description: 'Unique stock keeping unit' },
      brand: string,
      category: { type: 'string', description: 'Name of an existing category (see GET /categories). Send category or categoryId' },
      categoryId: { type: 'string', description: 'Id of an existing category. The API fills in whichever of the two you leave out' },
      description: string,
      price: { type: 'number', minimum: 0, description: 'At most 2 decimals' },
      compareAtPrice: { type: 'number', nullable: true, description: 'Old price; must be greater than price' },
      stock: { type: 'integer', minimum: 0 },
      shipsToday: { type: 'boolean' },
      specifications: { type: 'array', maxItems: 50, items: { type: 'object', required: ['label', 'value'], properties: { label: string, value: string } } },
    },
    example: productExample,
  },
  Product: {
    allOf: [
      ref('ProductInput'),
      {
        type: 'object',
        properties: {
          _id: string,
          currency: { type: 'string', example: 'USD' },
          inStock: { type: 'boolean' },
          discountPercent: { type: 'integer', example: 20 },
          images: { type: 'array', items: ref('Image') },
          ratingAverage: { type: 'number', example: 4.9 },
          ratingCount: { type: 'integer', example: 142 },
          createdAt: dateTime,
          updatedAt: dateTime,
        },
      },
    ],
  },
  Review: {
    type: 'object',
    properties: {
      _id: string,
      product: string,
      user: { type: 'object', nullable: true, properties: { _id: string, name: string, avatar: { allOf: [ref('Image')], nullable: true } } },
      rating: { type: 'integer', minimum: 1, maximum: 5 },
      comment: string,
      createdAt: dateTime,
    },
  },
  Cart: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            product: ref('Product'),
            quantity: integer,
            lineTotal: number,
            available: { type: 'boolean', description: 'False when stock dropped below the quantity' },
          },
        },
      },
      totalQuantity: integer,
      subtotal: number,
      currency: { type: 'string', example: 'USD' },
    },
  },
  ShippingAddress: {
    type: 'object',
    required: ['fullName', 'phone', 'line1', 'city', 'country'],
    properties: { fullName: string, phone: string, line1: string, line2: string, city: string, postalCode: string, country: { type: 'string', description: 'ISO alpha-2 code' } },
    example: addressExample,
  },
  Order: {
    type: 'object',
    properties: {
      _id: string,
      user: string,
      items: {
        type: 'array',
        items: { type: 'object', properties: { product: string, name: string, sku: string, image: string, price: number, quantity: integer, lineTotal: number } },
      },
      shippingAddress: ref('ShippingAddress'),
      total: number,
      currency: string,
      status: { type: 'string', enum: ORDER_STATUS_VALUES },
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
};

export const storePaths = {
  '/categories': {
    get: { tags: ['Categories'], summary: 'List all categories with their number of products', responses: { 200: success('Categories', { type: 'array', items: ref('Category') }) } },
    post: {
      tags: ['Categories'],
      summary: 'Create a category (admin, manager)',
      security: secured,
      requestBody: body(ref('CategoryInput'), categoryExample),
      responses: { 201: success('Category created', ref('Category')), ...staffErrors, 409: errorResponse('Conflict') },
    },
  },
  '/categories/{id}': {
    parameters: [idParam],
    get: { tags: ['Categories'], summary: 'Get a category', responses: { 200: success('Category', ref('Category')), 404: errorResponse('NotFound'), 422: errorResponse('ValidationError') } },
    patch: {
      tags: ['Categories'],
      summary: 'Update a category; renaming it also updates its products (admin, manager)',
      security: secured,
      requestBody: body({ type: 'object', description: 'Any subset of CategoryInput' }, { name: 'Camera drones' }),
      responses: { 200: success('Category updated', ref('Category')), ...staffErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
    delete: {
      tags: ['Categories'],
      summary: 'Delete a category that has no products (admin)',
      security: secured,
      responses: { 204: noContent, ...staffErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
  },
  '/products': {
    get: {
      tags: ['Products'],
      summary: 'List products with search, filters, sorting and pagination',
      parameters: [
        ...pageParams,
        { name: 'sort', in: 'query', schema: { type: 'string', example: '-ratingAverage,price' }, description: 'name, price, stock, ratingAverage, ratingCount, createdAt, updatedAt' },
        { name: 'fields', in: 'query', schema: { type: 'string', example: 'name,price,images' } },
        { name: 'category', in: 'query', schema: { type: 'string', example: 'Audio' }, description: 'Category name' },
        { name: 'categoryId', in: 'query', schema: { type: 'string' }, description: 'Category id. Use only one of category, categoryId and sameCategoryAs' },
        { name: 'sameCategoryAs', in: 'query', schema: { type: 'string' }, description: 'Product id: lists the other products in its category' },
        { name: 'brand', in: 'query', schema: string },
        { name: 'priceMin', in: 'query', schema: number },
        { name: 'priceMax', in: 'query', schema: number },
        { name: 'ratingMin', in: 'query', schema: number },
        { name: 'inStock', in: 'query', schema: { type: 'boolean' } },
        { name: 'onSale', in: 'query', schema: { type: 'boolean' } },
      ],
      responses: { 200: success('Products', { type: 'array', items: ref('Product') }, { paginated: true }), 404: errorResponse('NotFound'), 422: errorResponse('ValidationError') },
    },
    post: {
      tags: ['Products'],
      summary: 'Create a product (admin, manager)',
      security: secured,
      requestBody: body(ref('ProductInput'), productExample),
      responses: { 201: success('Product created', ref('Product')), ...staffErrors, 409: errorResponse('Conflict') },
    },
  },
  '/products/{id}': {
    parameters: [idParam],
    get: { tags: ['Products'], summary: 'Get a product', responses: { 200: success('Product', ref('Product')), 404: errorResponse('NotFound') } },
    patch: {
      tags: ['Products'],
      summary: 'Update some fields of a product (admin, manager)',
      security: secured,
      requestBody: body({ type: 'object', description: 'Any subset of ProductInput' }, { price: 179, stock: 25 }),
      responses: { 200: success('Product updated', ref('Product')), ...staffErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
    delete: {
      tags: ['Products'],
      summary: 'Delete a product with its images, reviews and favorites (admin)',
      security: secured,
      responses: { 204: noContent, ...staffErrors, 404: errorResponse('NotFound') },
    },
  },
  '/products/{id}/images': {
    parameters: [idParam],
    post: {
      tags: ['Products'],
      summary: 'Add gallery images, at most 10 per product (admin, manager)',
      security: secured,
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: { type: 'object', required: ['images'], properties: { images: { type: 'array', items: { type: 'string', format: 'binary' } } } },
          },
        },
      },
      responses: { 201: success('Images added', ref('Product')), 400: errorResponse('BadRequest'), ...staffErrors, 404: errorResponse('NotFound'), 413: errorResponse('PayloadTooLarge') },
    },
  },
  '/products/{id}/images/{imageId}': {
    parameters: [idParam, { ...idParam, name: 'imageId' }],
    delete: {
      tags: ['Products'],
      summary: 'Remove one gallery image (admin, manager)',
      security: secured,
      responses: { 200: success('Image removed', ref('Product')), ...staffErrors, 404: errorResponse('NotFound') },
    },
  },
  '/products/{id}/reviews': {
    parameters: [idParam],
    get: {
      tags: ['Products'],
      summary: 'List reviews, newest first',
      parameters: pagingOnly,
      responses: { 200: success('Reviews', { type: 'array', items: ref('Review') }, { paginated: true }), 404: errorResponse('NotFound') },
    },
    post: {
      tags: ['Products'],
      summary: 'Review a product (once per user)',
      security: secured,
      requestBody: body(
        { type: 'object', required: ['rating'], properties: { rating: { type: 'integer', minimum: 1, maximum: 5 }, comment: string } },
        { rating: 5, comment: 'Great sound' },
      ),
      responses: { 201: success('Review added', ref('Review')), ...authErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
  },
  '/products/{id}/reviews/{reviewId}': {
    parameters: [idParam, { ...idParam, name: 'reviewId' }],
    delete: {
      tags: ['Products'],
      summary: 'Delete your own review (admin, manager: any review)',
      security: secured,
      responses: { 204: noContent, ...staffErrors, 404: errorResponse('NotFound') },
    },
  },
  '/cart': {
    get: { tags: ['Cart'], summary: 'Get your cart with current prices', security: secured, responses: { 200: success('Cart', ref('Cart')), 401: errorResponse('Unauthorized') } },
    delete: { tags: ['Cart'], summary: 'Empty your cart', security: secured, responses: { 204: noContent, 401: errorResponse('Unauthorized') } },
  },
  '/cart/items': {
    post: {
      tags: ['Cart'],
      summary: 'Add to cart (adds to the quantity if already there)',
      security: secured,
      requestBody: body(
        { type: 'object', required: ['productId'], properties: { productId: string, quantity: { type: 'integer', minimum: 1, maximum: 99, default: 1 } } },
        { productId: idParam.schema.example, quantity: 1 },
      ),
      responses: { 200: success('Cart', ref('Cart')), ...authErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
  },
  '/cart/items/{productId}': {
    parameters: [productIdParam],
    patch: {
      tags: ['Cart'],
      summary: 'Set the quantity of a product',
      security: secured,
      requestBody: body({ type: 'object', required: ['quantity'], properties: { quantity: { type: 'integer', minimum: 1, maximum: 99 } } }, { quantity: 2 }),
      responses: { 200: success('Cart', ref('Cart')), ...authErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
    delete: { tags: ['Cart'], summary: 'Remove a product', security: secured, responses: { 200: success('Cart', ref('Cart')), ...authErrors } },
  },
  '/favorites': {
    get: {
      tags: ['Favorites'],
      summary: 'List your favorite products',
      security: secured,
      parameters: pagingOnly,
      responses: { 200: success('Products', { type: 'array', items: ref('Product') }, { paginated: true }), ...authErrors },
    },
  },
  '/favorites/{productId}': {
    parameters: [productIdParam],
    put: { tags: ['Favorites'], summary: 'Add a favorite', security: secured, responses: { 204: noContent, ...authErrors, 404: errorResponse('NotFound') } },
    delete: { tags: ['Favorites'], summary: 'Remove a favorite', security: secured, responses: { 204: noContent, ...authErrors } },
  },
  '/cards': {
    get: { tags: ['Cards'], summary: 'List your saved cards, default first', security: secured, responses: { 200: success('Cards', { type: 'array', items: ref('Card') }), 401: errorResponse('Unauthorized') } },
    post: {
      tags: ['Cards'],
      summary: 'Save a card (at most 10)',
      description: 'Your first card becomes the default. Unknown fields, such as a full card number or CVV, are refused.',
      security: secured,
      requestBody: body(ref('CardInput'), cardExample),
      responses: { 201: success('Card saved', ref('Card')), ...authErrors, 409: errorResponse('Conflict') },
    },
  },
  '/cards/{id}': {
    parameters: [idParam],
    get: { tags: ['Cards'], summary: 'Get a saved card', security: secured, responses: { 200: success('Card', ref('Card')), ...authErrors, 404: errorResponse('NotFound') } },
    patch: {
      tags: ['Cards'],
      summary: 'Change the name or expiry date, or make it the default',
      security: secured,
      requestBody: body({ type: 'object', additionalProperties: false, properties: editableCardFields }, { isDefault: true }),
      responses: { 200: success('Card updated', ref('Card')), ...authErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
    delete: { tags: ['Cards'], summary: 'Delete a saved card', security: secured, responses: { 204: noContent, ...authErrors, 404: errorResponse('NotFound') } },
  },
  '/orders': {
    get: {
      tags: ['Orders'],
      summary: 'List your orders (admin, manager: all orders)',
      security: secured,
      parameters: [...pagingOnly, { name: 'status', in: 'query', schema: { type: 'string', enum: ORDER_STATUS_VALUES } }],
      responses: { 200: success('Orders', { type: 'array', items: ref('Order') }, { paginated: true }), ...authErrors },
    },
    post: {
      tags: ['Orders'],
      summary: 'Order everything in your cart',
      description: 'Takes the items out of stock and empties the cart. If any product is short of stock, nothing is ordered and the cart is kept.',
      security: secured,
      requestBody: body({ type: 'object', required: ['shippingAddress'], properties: { shippingAddress: ref('ShippingAddress') } }, { shippingAddress: addressExample }),
      responses: { 201: success('Order placed', ref('Order')), 400: errorResponse('BadRequest'), ...authErrors, 409: errorResponse('Conflict') },
    },
  },
  '/orders/{id}': {
    parameters: [idParam],
    get: { tags: ['Orders'], summary: 'Get an order', security: secured, responses: { 200: success('Order', ref('Order')), ...authErrors, 404: errorResponse('NotFound') } },
  },
  '/orders/{id}/cancel': {
    parameters: [idParam],
    post: {
      tags: ['Orders'],
      summary: 'Cancel an order that has not shipped; items go back in stock',
      security: secured,
      responses: { 200: success('Order cancelled', ref('Order')), ...authErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
  },
  '/orders/{id}/status': {
    parameters: [idParam],
    patch: {
      tags: ['Orders'],
      summary: 'Change an order status (admin, manager)',
      description: 'pending → confirmed → shipped → delivered. Pending and confirmed orders can also be cancelled.',
      security: secured,
      requestBody: body({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ORDER_STATUS_VALUES } } }, { status: 'confirmed' }),
      responses: { 200: success('Order updated', ref('Order')), ...staffErrors, 404: errorResponse('NotFound'), 409: errorResponse('Conflict') },
    },
  },
};
