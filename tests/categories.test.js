import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { Category } from '../src/models/category.model.js';
import { Product } from '../src/models/product.model.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, loginAs } from './helpers/factory.js';

const app = createApp();

beforeAll(setupTestDatabase);
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

const send = (method, url, token, body) => {
  const req = request(app)[method](`/api/v1${url}`);
  if (token) req.set(bearer(token));
  return body ? req.send(body) : req;
};
const product = (sku, category) => ({ name: `Product ${sku}`, sku, category, price: 10 });

describe('Categories', () => {
  it('lists categories by name with product counts, without login', async () => {
    const [phones] = await Category.create([{ name: 'Phones' }, { name: 'Audio', description: 'Headphones and speakers' }]);
    await Product.create([product('PHN-1', 'Phones'), product('PHN-2', 'Phones')]);

    const res = await send('get', '/categories');
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => [c.name, c.productCount])).toEqual([['Audio', 0], ['Phones', 2]]);
    expect((await send('get', `/categories/${phones._id}`)).body.data).toMatchObject({ name: 'Phones', productCount: 2 });
    expect((await send('get', '/categories/6650f1c2a1b2c3d4e5f60718')).status).toBe(404);
  });

  it('lets managers create and edit, and only admins delete', async () => {
    const user = await loginAs(app);
    const manager = await loginAs(app, ROLES.MANAGER);
    const admin = await loginAs(app, ROLES.ADMIN);

    expect((await send('post', '/categories', null, { name: 'Drones' })).status).toBe(401);
    expect((await send('post', '/categories', user.accessToken, { name: 'Drones' })).status).toBe(403);
    const created = await send('post', '/categories', manager.accessToken, { name: 'Drones' });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: 'Drones', productCount: 0 });

    const url = `/categories/${created.body.data._id}`;
    expect((await send('patch', url, manager.accessToken, { description: 'Flying cameras' })).body.data.description).toBe('Flying cameras');
    expect((await send('delete', url, manager.accessToken)).status).toBe(403);
    expect((await send('delete', url, admin.accessToken)).status).toBe(204);
    expect((await send('get', url)).status).toBe(404);
  });

  it('rejects duplicate names in any case, and invalid bodies', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [, phones] = await Category.create([{ name: 'Audio' }, { name: 'Phones' }]);
    expect((await send('post', '/categories', accessToken, { name: 'audio' })).status).toBe(409);
    expect((await send('patch', `/categories/${phones._id}`, accessToken, { name: 'AUDIO' })).status).toBe(409);
    expect((await send('post', '/categories', accessToken, {})).status).toBe(422);
    expect((await send('patch', `/categories/${phones._id}`, accessToken, {})).status).toBe(422);
  });

  it('moves products along when a category is renamed', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const audio = await Category.create({ name: 'Audio' });
    await Product.create([product('AUD-1', 'Audio'), product('PHN-1', 'Phones')]);

    const res = await send('patch', `/categories/${audio._id}`, accessToken, { name: 'Sound' });
    expect(res.body.data).toMatchObject({ name: 'Sound', productCount: 1 });
    expect((await send('get', '/products?category=Sound')).body.data.map((p) => p.sku)).toEqual(['AUD-1']);
    expect((await send('get', '/products?category=Audio')).body.data).toEqual([]);
    expect(await Product.countDocuments({ category: 'Phones' })).toBe(1);
  });

  it('keeps a category that still has products', async () => {
    const { accessToken } = await loginAs(app, ROLES.ADMIN);
    const audio = await Category.create({ name: 'Audio' });
    await Product.create(product('AUD-1', 'Audio'));
    expect((await send('delete', `/categories/${audio._id}`, accessToken)).status).toBe(409);
    expect(await Category.countDocuments()).toBe(1);
  });

  it('links products by category id or name and keeps the two in step', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [audio, phones] = await Category.create([{ name: 'Audio' }, { name: 'Phones' }]);
    const [audioId, phonesId] = [String(audio._id), String(phones._id)];
    const { category: _name, ...bare } = product('AUD-1', 'Audio');

    const byId = await send('post', '/products', accessToken, { ...bare, categoryId: audioId });
    expect(byId.status).toBe(201);
    expect(byId.body.data).toMatchObject({ category: 'Audio', categoryId: audioId });
    const byName = await send('post', '/products', accessToken, product('PHN-1', 'Phones'));
    expect(byName.body.data).toMatchObject({ category: 'Phones', categoryId: phonesId });

    const list = await send('get', `/products?categoryId=${audioId}`);
    expect(list.body.data.map((p) => p.sku)).toEqual(['AUD-1']);
    const moved = await send('patch', `/products/${byId.body.data._id}`, accessToken, { categoryId: phonesId });
    expect(moved.body.data).toMatchObject({ category: 'Phones', categoryId: phonesId });

    for (const bad of [{}, { categoryId: '6650f1c2a1b2c3d4e5f60718' }, { category: 'Audio', categoryId: phonesId }]) {
      expect((await send('post', '/products', accessToken, { ...bare, sku: 'BAD-1', ...bad })).status).toBe(422);
    }
    expect((await send('get', `/products?category=Audio&categoryId=${audioId}`)).status).toBe(422);
  });

  it('only accepts existing categories on products', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const refused = await send('post', '/products', accessToken, product('DRN-1', 'Drones'));
    expect(refused.status).toBe(422);
    expect(refused.body.errors[0].field).toBe('body.category');

    await send('post', '/categories', accessToken, { name: 'Drones' });
    const created = await send('post', '/products', accessToken, product('DRN-1', 'Drones'));
    expect(created.status).toBe(201);
    const url = `/products/${created.body.data._id}`;
    expect((await send('patch', url, accessToken, { category: 'Boats' })).status).toBe(422);
    expect((await send('patch', url, accessToken, { price: 12 })).status).toBe(200);
  });
});
