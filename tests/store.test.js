import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { Cart } from '../src/models/cart.model.js';
import { Category } from '../src/models/category.model.js';
import { Order } from '../src/models/order.model.js';
import { Product } from '../src/models/product.model.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, loginAs, pngBuffer } from './helpers/factory.js';

const app = createApp();
const api = '/api/v1';

beforeAll(setupTestDatabase);
beforeEach(() => Category.create([{ name: 'Audio' }, { name: 'Accessories' }]));
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

const headphones = (overrides = {}) => ({
  name: 'Pulse ANC Headphones',
  sku: 'AUD-PULSE-ANC',
  brand: 'BuySmart',
  category: 'Audio',
  description: 'Hybrid active noise cancellation.',
  price: 199,
  compareAtPrice: 249,
  stock: 18,
  shipsToday: true,
  specifications: [{ label: 'Weight', value: '254 g' }],
  ...overrides,
});
const stand = (overrides = {}) => headphones({ name: 'Trio Stand', sku: 'ACC-TRIO', category: 'Accessories', price: 79.99, compareAtPrice: null, stock: 3, ...overrides });
const shippingAddress = { fullName: 'Jane Doe', phone: '+1 555 0100', line1: '1 Main Street', city: 'Springfield', country: 'us' };

const stockOf = async (product) => (await Product.findById(product._id)).stock;
const send = (method, url, token, body) => {
  const req = request(app)[method](`${api}${url}`);
  if (token) req.set(bearer(token));
  return body ? req.send(body) : req;
};
const add = (token, product, quantity) => send('post', '/cart/items', token, { productId: String(product._id), quantity });
const checkout = (token) => send('post', '/orders', token, { shippingAddress });

describe('Products', () => {
  it('returns everything the product details screen needs', async () => {
    const product = await Product.create(headphones());
    const res = await send('get', `/products/${product._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      ...headphones(),
      currency: 'USD',
      inStock: true,
      discountPercent: 20,
      images: [],
      ratingAverage: 0,
      ratingCount: 0,
    });
    expect((await send('get', '/products/6650f1c2a1b2c3d4e5f60718')).status).toBe(404);
  });

  it('filters, searches, sorts and selects fields', async () => {
    await Product.create([headphones(), stand(), headphones({ name: 'Old Phone', sku: 'PHN-OLD', category: 'Phones', price: 50, compareAtPrice: null, stock: 0 })]);
    const skus = async (query) => (await send('get', `/products?${query}`)).body.data.map((p) => p.sku);

    expect(await skus('category=Audio')).toEqual(['AUD-PULSE-ANC']);
    expect(await skus('sort=price')).toEqual(['PHN-OLD', 'ACC-TRIO', 'AUD-PULSE-ANC']);
    expect(await skus('priceMin=60&priceMax=100')).toEqual(['ACC-TRIO']);
    expect(await skus('inStock=false')).toEqual(['PHN-OLD']);
    expect(await skus('inStock=true&sort=price')).toEqual(['ACC-TRIO', 'AUD-PULSE-ANC']);
    expect(await skus('onSale=true')).toEqual(['AUD-PULSE-ANC']);
    expect(await skus('onSale=false&sort=price')).toEqual(['PHN-OLD', 'ACC-TRIO']);
    expect(await skus('search=trio')).toEqual(['ACC-TRIO']);
    expect(await skus('category=Food')).toEqual([]);

    const [picked] = (await send('get', '/products?fields=name&category=Audio')).body.data;
    expect(picked).toEqual({ _id: expect.any(String), name: 'Pulse ANC Headphones', currency: 'USD' });
  });

  it('lists the other products in the same category', async () => {
    const [current] = await Product.create([
      headphones(),
      headphones({ name: 'Buds', sku: 'AUD-BUDS', price: 99 }),
      headphones({ name: 'Speaker', sku: 'AUD-SPEAKER', price: 149, stock: 0 }),
      stand(),
    ]);
    const list = (query) => send('get', `/products?sameCategoryAs=${query}`);
    const skus = async (query) => (await list(query)).body.data.map((p) => p.sku);

    expect(await skus(`${current._id}&sort=price`)).toEqual(['AUD-BUDS', 'AUD-SPEAKER']);
    expect(await skus(`${current._id}&inStock=true`)).toEqual(['AUD-BUDS']);
    const page = await list(`${current._id}&limit=1`);
    expect(page.body.pagination).toMatchObject({ total: 2, totalPages: 2 });

    expect((await list('6650f1c2a1b2c3d4e5f60718')).status).toBe(404);
    expect((await list('not-an-id')).status).toBe(422);
    expect((await list(`${current._id}&category=Audio`)).status).toBe(422);
  });

  it('lets managers create and edit, and only admins delete', async () => {
    const user = await loginAs(app);
    const manager = await loginAs(app, ROLES.MANAGER);
    const admin = await loginAs(app, ROLES.ADMIN);

    expect((await send('post', '/products', null, headphones())).status).toBe(401);
    expect((await send('post', '/products', user.accessToken, headphones())).status).toBe(403);
    const created = await send('post', '/products', manager.accessToken, headphones());
    expect(created.status).toBe(201);
    expect((await send('post', '/products', manager.accessToken, headphones())).status).toBe(409);

    const url = `/products/${created.body.data._id}`;
    const updated = await send('patch', url, manager.accessToken, { price: 179.5 });
    expect(updated.body.data).toMatchObject({ price: 179.5, stock: 18 });
    expect((await send('delete', url, manager.accessToken)).status).toBe(403);
    expect((await send('delete', url, admin.accessToken)).status).toBe(204);
    expect((await send('get', url)).status).toBe(404);
  });

  it('rejects invalid prices, and clients cannot set ratings', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    expect((await send('post', '/products', accessToken, headphones({ price: 1.999 }))).status).toBe(422);
    expect((await send('post', '/products', accessToken, headphones({ price: 300 }))).status).toBe(422);
    const res = await send('post', '/products', accessToken, headphones({ ratingAverage: 5, ratingCount: 999 }));
    expect(res.body.data).toMatchObject({ ratingAverage: 0, ratingCount: 0 });
    // Raising the price above the old price is caught on update as well.
    expect((await send('patch', `/products/${res.body.data._id}`, accessToken, { price: 260 })).status).toBe(422);
  });

  it('uploads and removes gallery images', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const product = await Product.create(headphones());
    const uploaded = await request(app)
      .post(`${api}/products/${product._id}/images`)
      .set(bearer(accessToken))
      .attach('images', pngBuffer(), 'front.png')
      .attach('images', pngBuffer(), 'side.png');
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.data.images).toHaveLength(2);

    const removed = await send('delete', `/products/${product._id}/images/${uploaded.body.data.images[0]._id}`, accessToken);
    expect(removed.body.data.images).toHaveLength(1);
  });
});

describe('Reviews', () => {
  it('keeps the rating summary up to date and allows one review per user', async () => {
    const product = await Product.create(headphones());
    const url = `/products/${product._id}/reviews`;
    const [first, second] = [await loginAs(app), await loginAs(app)];

    expect((await send('post', url, null, { rating: 5 })).status).toBe(401);
    expect((await send('post', url, first.accessToken, { rating: 6 })).status).toBe(422);
    const review = await send('post', url, first.accessToken, { rating: 5, comment: 'Great' });
    expect(review.status).toBe(201);
    expect((await send('post', url, first.accessToken, { rating: 1 })).status).toBe(409);
    await send('post', url, second.accessToken, { rating: 4 });
    expect(await Product.findById(product._id)).toMatchObject({ ratingAverage: 4.5, ratingCount: 2 });

    const list = await send('get', url);
    expect(list.body.pagination.total).toBe(2);
    expect(list.body.data[0].user).not.toHaveProperty('email');

    const reviewUrl = `${url}/${review.body.data._id}`;
    expect((await send('delete', reviewUrl, second.accessToken)).status).toBe(403);
    expect((await send('delete', reviewUrl, first.accessToken)).status).toBe(204);
    expect(await Product.findById(product._id)).toMatchObject({ ratingAverage: 4, ratingCount: 1 });
  });
});

describe('Favorites', () => {
  it('adds once, lists and removes', async () => {
    const { accessToken } = await loginAs(app);
    const product = await Product.create(headphones());
    const url = `/favorites/${product._id}`;
    expect((await send('put', url, accessToken)).status).toBe(204);
    expect((await send('put', url, accessToken)).status).toBe(204);

    const list = await send('get', '/favorites', accessToken);
    expect(list.body.data.map((p) => p.sku)).toEqual(['AUD-PULSE-ANC']);
    expect((await send('delete', url, accessToken)).status).toBe(204);
    expect((await send('get', '/favorites', accessToken)).body.data).toEqual([]);
    expect((await send('put', '/favorites/6650f1c2a1b2c3d4e5f60718', accessToken)).status).toBe(404);
  });
});

describe('Cart', () => {
  it('adds, merges, updates and removes items with correct totals', async () => {
    const { accessToken } = await loginAs(app);
    const [a, b] = await Product.create([headphones(), stand()]);

    expect((await send('get', '/cart')).status).toBe(401);
    expect((await send('get', '/cart', accessToken)).body.data).toEqual({ items: [], totalQuantity: 0, subtotal: 0, currency: 'USD' });
    await add(accessToken, a);
    await add(accessToken, a, 2);
    const cart = await add(accessToken, b, 3);
    expect(cart.body.data).toMatchObject({ totalQuantity: 6, subtotal: 836.97 });
    expect(cart.body.data.items[1]).toMatchObject({ quantity: 3, lineTotal: 239.97, available: true });

    expect((await add(accessToken, b)).status).toBe(409);
    expect((await send('patch', `/cart/items/${a._id}`, accessToken, { quantity: 0 })).status).toBe(422);
    const changed = await send('patch', `/cart/items/${a._id}`, accessToken, { quantity: 1 });
    expect(changed.body.data.subtotal).toBe(438.97);
    const removed = await send('delete', `/cart/items/${b._id}`, accessToken);
    expect(removed.body.data.subtotal).toBe(199);
    expect((await send('delete', '/cart', accessToken)).status).toBe(204);
    expect((await send('get', '/cart', accessToken)).body.data.items).toEqual([]);
  });
});

describe('Orders', () => {
  it('checks out the cart, takes stock and keeps the purchase price', async () => {
    const { accessToken } = await loginAs(app);
    const product = await Product.create(headphones());
    await add(accessToken, product, 2);

    const order = await checkout(accessToken);
    expect(order.status).toBe(201);
    expect(order.body.data).toMatchObject({ total: 398, status: 'pending', shippingAddress: { country: 'US' } });
    expect(await stockOf(product)).toBe(16);
    expect((await send('get', '/cart', accessToken)).body.data.items).toEqual([]);
    expect((await checkout(accessToken)).status).toBe(400);

    await Product.updateOne({ _id: product._id }, { price: 1 });
    const later = await send('get', `/orders/${order.body.data._id}`, accessToken);
    expect(later.body.data.items[0]).toMatchObject({ price: 199, lineTotal: 398 });
  });

  it('orders nothing and keeps the cart when one product is short of stock', async () => {
    const { accessToken } = await loginAs(app);
    const [a, b] = await Product.create([headphones(), stand()]);
    await add(accessToken, a, 2);
    await add(accessToken, b, 2);
    await Product.updateOne({ _id: b._id }, { stock: 1 });

    expect((await checkout(accessToken)).status).toBe(409);
    expect(await stockOf(a)).toBe(18);
    expect(await stockOf(b)).toBe(1);
    expect(await Order.countDocuments()).toBe(0);
    const cart = (await send('get', '/cart', accessToken)).body.data;
    expect(cart.items.map((item) => item.available)).toEqual([true, false]);
  });

  it('still checks out after a product in the cart is deleted from the store', async () => {
    const { accessToken } = await loginAs(app);
    const admin = await loginAs(app, ROLES.ADMIN);
    const [a, b] = await Product.create([headphones(), stand()]);
    await add(accessToken, a);
    await add(accessToken, b);
    await send('delete', `/products/${b._id}`, admin.accessToken);
    const order = await checkout(accessToken);
    expect(order.status).toBe(201);
    expect(order.body.data.total).toBe(199);
  });

  it('never oversells the last unit or orders the same cart twice', async () => {
    const [first, second] = [await loginAs(app), await loginAs(app)];
    const last = await Product.create(headphones({ stock: 1 }));
    await add(first.accessToken, last);
    await add(second.accessToken, last);
    const race = await Promise.all([checkout(first.accessToken), checkout(second.accessToken)]);
    expect(race.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await stockOf(last)).toBe(0);

    const plenty = await Product.create(stand());
    await Cart.deleteMany({});
    await add(first.accessToken, plenty);
    const double = await Promise.all([checkout(first.accessToken), checkout(first.accessToken)]);
    expect(double.map((res) => res.status).sort()).toEqual([201, 400]);
    expect(await stockOf(plenty)).toBe(2);
  });

  it('hides orders from other customers; staff see all and move them along', async () => {
    const [owner, other] = [await loginAs(app), await loginAs(app)];
    const manager = await loginAs(app, ROLES.MANAGER);
    const product = await Product.create(headphones());
    await add(owner.accessToken, product);
    const url = `/orders/${(await checkout(owner.accessToken)).body.data._id}`;

    expect((await send('get', url, other.accessToken)).status).toBe(404);
    expect((await send('post', `${url}/cancel`, other.accessToken)).status).toBe(404);
    expect((await send('get', '/orders', other.accessToken)).body.data).toEqual([]);
    expect((await send('get', '/orders?status=pending', manager.accessToken)).body.data).toHaveLength(1);

    const setStatus = (token, status) => send('patch', `${url}/status`, token, { status });
    expect((await setStatus(owner.accessToken, 'delivered')).status).toBe(403);
    expect((await setStatus(manager.accessToken, 'delivered')).status).toBe(409);
    expect((await setStatus(manager.accessToken, 'confirmed')).status).toBe(200);
    expect((await setStatus(manager.accessToken, 'shipped')).status).toBe(200);
    expect((await send('post', `${url}/cancel`, owner.accessToken)).status).toBe(409);
  });

  it('restocks exactly once when cancelled', async () => {
    const { accessToken } = await loginAs(app);
    const product = await Product.create(headphones());
    await add(accessToken, product, 5);
    const url = `/orders/${(await checkout(accessToken)).body.data._id}/cancel`;
    const results = await Promise.all([send('post', url, accessToken), send('post', url, accessToken)]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await stockOf(product)).toBe(18);
  });
});
