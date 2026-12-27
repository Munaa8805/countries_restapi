import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, createUser, loginAs } from './helpers/factory.js';

const app = createApp();
const api = '/api/v1/users';

beforeAll(setupTestDatabase);
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

describe('role-based access to /users', () => {
  it('requires authentication', async () => {
    expect((await request(app).get(api)).status).toBe(401);
  });

  it('forbids regular users', async () => {
    const { accessToken } = await loginAs(app, ROLES.USER);
    const res = await request(app).get(api).set(bearer(accessToken));
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('lets managers read but not write', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const target = await createUser();

    expect((await request(app).get(api).set(bearer(accessToken))).status).toBe(200);
    expect((await request(app).get(`${api}/${target._id}`).set(bearer(accessToken))).status).toBe(200);
    expect(
      (await request(app).post(api).set(bearer(accessToken)).send({ name: 'New', email: 'n@example.com', password: 'Password1' }))
        .status,
    ).toBe(403);
    expect((await request(app).patch(`${api}/${target._id}`).set(bearer(accessToken)).send({ name: 'X Y' })).status).toBe(403);
    expect((await request(app).delete(`${api}/${target._id}`).set(bearer(accessToken))).status).toBe(403);
  });
});

describe('admin user management', () => {
  let admin;

  beforeEach(async () => {
    admin = await loginAs(app, ROLES.ADMIN);
  });

  it('creates a user with a role', async () => {
    const res = await request(app)
      .post(api)
      .set(bearer(admin.accessToken))
      .send({ name: 'Mark Manager', email: 'manager@example.com', password: 'Manager123', role: 'manager' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: 'manager@example.com', role: 'manager' });
    expect(res.body.data.password).toBeUndefined();
  });

  it('sets a phone number when creating and updating a user', async () => {
    const created = await request(app)
      .post(api)
      .set(bearer(admin.accessToken))
      .send({ name: 'Pat Phone', email: 'pat@example.com', password: 'Password1', phone: '(555) 010-0199' });
    expect(created.status).toBe(201);
    expect(created.body.data.phone).toBe('(555) 010-0199');

    const updated = await request(app)
      .patch(`${api}/${created.body.data._id}`)
      .set(bearer(admin.accessToken))
      .send({ phone: '+15550100123' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.phone).toBe('+15550100123');
  });

  it('sets an address when creating and updating a user', async () => {
    const address = { streetAddress: '1 Main Street', city: 'Boston', state: 'MA', zipCode: '02108', country: 'US' };
    const created = await request(app)
      .post(api)
      .set(bearer(admin.accessToken))
      .send({ name: 'Ann Address', email: 'ann@example.com', password: 'Password1', address });
    expect(created.status).toBe(201);
    expect(created.body.data.address).toEqual(address);

    const updated = await request(app)
      .patch(`${api}/${created.body.data._id}`)
      .set(bearer(admin.accessToken))
      .send({ address: { ...address, aptSuite: 'Suite 9' } });
    expect(updated.status).toBe(200);
    expect(updated.body.data.address).toEqual({ ...address, aptSuite: 'Suite 9' });
  });

  it('rejects a duplicate email', async () => {
    const existing = await createUser();
    const res = await request(app)
      .post(api)
      .set(bearer(admin.accessToken))
      .send({ name: 'Dup', email: existing.email, password: 'Password1' });
    expect(res.status).toBe(409);
  });

  it('paginates, filters and searches users', async () => {
    for (let i = 0; i < 5; i += 1) await createUser({ name: `Searchable ${i}` });
    await createUser({ role: ROLES.MANAGER, name: 'Manager Person' });

    const page = await request(app).get(`${api}?page=2&limit=3&sort=name`).set(bearer(admin.accessToken));
    expect(page.status).toBe(200);
    expect(page.body.data).toHaveLength(3);
    expect(page.body.pagination).toMatchObject({ page: 2, limit: 3, total: 7, totalPages: 3, hasNextPage: true, hasPrevPage: true });

    const managers = await request(app).get(`${api}?role=manager`).set(bearer(admin.accessToken));
    expect(managers.body.data.map((u) => u.name)).toEqual(['Manager Person']);

    const search = await request(app).get(`${api}?search=searchable`).set(bearer(admin.accessToken));
    expect(search.body.pagination.total).toBe(5);
  });

  it('rejects an out-of-range limit', async () => {
    const res = await request(app).get(`${api}?limit=1000`).set(bearer(admin.accessToken));
    expect(res.status).toBe(422);
  });

  it('updates a user role and deactivates the account', async () => {
    const target = await loginAs(app, ROLES.USER);
    const res = await request(app)
      .patch(`${api}/${target.user._id}`)
      .set(bearer(admin.accessToken))
      .send({ role: 'manager', isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ role: 'manager', isActive: false });

    const me = await request(app).get('/api/v1/auth/me').set(bearer(target.accessToken));
    expect(me.status).toBe(401);
  });

  it('prevents admins from demoting or deleting themselves', async () => {
    const demote = await request(app).patch(`${api}/${admin.user._id}`).set(bearer(admin.accessToken)).send({ role: 'user' });
    expect(demote.status).toBe(403);
    const del = await request(app).delete(`${api}/${admin.user._id}`).set(bearer(admin.accessToken));
    expect(del.status).toBe(403);
  });

  it('deletes a user', async () => {
    const target = await createUser();
    const res = await request(app).delete(`${api}/${target._id}`).set(bearer(admin.accessToken));
    expect(res.status).toBe(204);
    expect((await request(app).get(`${api}/${target._id}`).set(bearer(admin.accessToken))).status).toBe(404);
  });

  it('returns 404 for a missing user and 422 for an invalid id', async () => {
    expect((await request(app).get(`${api}/507f1f77bcf86cd799439011`).set(bearer(admin.accessToken))).status).toBe(404);
    const invalid = await request(app).get(`${api}/not-an-id`).set(bearer(admin.accessToken));
    expect(invalid.status).toBe(422);
    expect(invalid.body.errors[0]).toEqual({ field: 'params.id', message: 'Invalid id' });
  });
});
