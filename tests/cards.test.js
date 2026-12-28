import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { Card } from '../src/models/card.model.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, loginAs } from './helpers/factory.js';

const app = createApp();
const nextYear = new Date().getUTCFullYear() + 1;
const visa = (overrides = {}) => ({ cardholderName: 'Jane Doe', brand: 'visa', last4: '4242', expMonth: 12, expYear: nextYear, ...overrides });

beforeAll(async () => {
  await setupTestDatabase();
  await Card.createIndexes();
});
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

/** Sends a request to /cards as the given user. */
const send = (method, path, token, body) => {
  const req = request(app)[method](`/api/v1/cards${path}`);
  if (token) req.set(bearer(token));
  return body ? req.send(body) : req;
};
/** The user's cards as "last4" strings, with * after the default. */
const summary = async (token) => (await send('get', '', token)).body.data.map((c) => c.last4 + (c.isDefault ? '*' : ''));

describe('Saved cards', () => {
  it('requires login', async () => {
    expect((await send('get', '')).status).toBe(401);
    expect((await send('post', '', null, visa())).status).toBe(401);
  });

  it('saves, reads, updates and deletes a card', async () => {
    const { accessToken } = await loginAs(app);
    const created = await send('post', '', accessToken, visa({ last4: '0042' }));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject(visa({ last4: '0042', isDefault: true, isExpired: false }));

    const path = `/${created.body.data._id}`;
    expect((await send('get', path, accessToken)).body.data).toEqual(created.body.data);
    const updated = await send('patch', path, accessToken, { cardholderName: 'Jane Smith', expMonth: 6 });
    expect(updated.body.data).toMatchObject({ cardholderName: 'Jane Smith', expMonth: 6, expYear: nextYear, isDefault: true });

    expect((await send('delete', path, accessToken)).status).toBe(204);
    expect((await send('get', path, accessToken)).status).toBe(404);
  });

  it('refuses a full card number or CVV and does not repeat them back', async () => {
    const { accessToken } = await loginAs(app);
    const number = '4242424242424242';
    for (const extra of [{ number }, { cvv: '987' }, { last4: number }, { cardholderName: number }]) {
      const res = await send('post', '', accessToken, visa(extra));
      expect(res.status).toBe(422);
      expect(JSON.stringify(res.body)).not.toMatch(/4242424242424242|987/);
    }
    expect(await Card.countDocuments()).toBe(0);
  });

  it('refuses expired, invalid, empty and duplicate cards', async () => {
    const { accessToken } = await loginAs(app);
    for (const bad of [{ expYear: 2020 }, { expMonth: 13 }, { brand: 'store' }, { isDefault: false }]) {
      expect((await send('post', '', accessToken, visa(bad))).status).toBe(422);
    }
    const { body } = await send('post', '', accessToken, visa());
    expect((await send('post', '', accessToken, visa())).status).toBe(409);
    expect((await send('patch', `/${body.data._id}`, accessToken, {})).status).toBe(422);
    expect((await send('patch', `/${body.data._id}`, accessToken, { expYear: 2020 })).status).toBe(422);
    expect(await summary(accessToken)).toEqual(['4242*']);
  });

  it('keeps exactly one default card', async () => {
    const { accessToken } = await loginAs(app);
    const first = (await send('post', '', accessToken, visa({ last4: '1111' }))).body.data;
    await send('post', '', accessToken, visa({ last4: '2222' }));
    expect(await summary(accessToken)).toEqual(['1111*', '2222']);

    const third = (await send('post', '', accessToken, visa({ last4: '3333', isDefault: true }))).body.data;
    expect(await summary(accessToken)).toEqual(['3333*', '2222', '1111']);

    await send('patch', `/${first._id}`, accessToken, { isDefault: true });
    expect(await summary(accessToken)).toEqual(['1111*', '3333', '2222']);

    await send('delete', `/${first._id}`, accessToken);
    expect(await summary(accessToken)).toEqual(['3333*', '2222']);
    expect(third.isDefault).toBe(true);
  });

  it('limits how many cards a user can save', async () => {
    const { accessToken } = await loginAs(app);
    for (let i = 0; i < 10; i += 1) await send('post', '', accessToken, visa({ last4: `000${i}` })).expect(201);
    expect((await send('post', '', accessToken, visa())).status).toBe(409);
  });

  it("hides a user's cards from everyone else and deletes them with the account", async () => {
    const owner = await loginAs(app);
    const admin = await loginAs(app, ROLES.ADMIN);
    const path = `/${(await send('post', '', owner.accessToken, visa())).body.data._id}`;

    expect((await send('get', path, admin.accessToken)).status).toBe(404);
    expect((await send('patch', path, admin.accessToken, { isDefault: true })).status).toBe(404);
    expect((await send('delete', path, admin.accessToken)).status).toBe(404);
    expect(await summary(admin.accessToken)).toEqual([]);

    await request(app).delete(`/api/v1/users/${owner.user._id}`).set(bearer(admin.accessToken)).expect(204);
    expect(await Card.countDocuments()).toBe(0);
  });
});
