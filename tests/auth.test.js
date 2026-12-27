import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { RefreshToken } from '../src/models/refreshToken.model.js';
import { User } from '../src/models/user.model.js';
import { hashToken } from '../src/utils/crypto.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, createUser, loginAs, PASSWORD } from './helpers/factory.js';

const app = createApp();
const api = '/api/v1/auth';

beforeAll(setupTestDatabase);
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

describe('POST /auth/register', () => {
  const payload = { name: 'Jane Doe', email: 'Jane@Example.com', password: 'Secret123' };

  it('registers a user, returns tokens and never exposes the password', async () => {
    const res = await request(app).post(`${api}/register`).send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({ name: 'Jane Doe', email: 'jane@example.com', role: 'user' });
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.headers['set-cookie'].join(';')).toMatch(/refreshToken=.*HttpOnly/i);

    const stored = await User.findOne({ email: 'jane@example.com' }).select('+password');
    expect(stored.password).not.toBe(payload.password);
    expect(await stored.comparePassword(payload.password)).toBe(true);
  });

  it('ignores a role sent by the client', async () => {
    const res = await request(app).post(`${api}/register`).send({ ...payload, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('user');
  });

  it('rejects duplicate email with 409', async () => {
    await request(app).post(`${api}/register`).send(payload);
    const res = await request(app).post(`${api}/register`).send(payload);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, message: 'Email is already registered' });
  });

  it('validates the request body with 422', async () => {
    const res = await request(app).post(`${api}/register`).send({ name: 'J', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.message).toBe('Validation failed');
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['body.name', 'body.email', 'body.password']));
  });
});

describe('POST /auth/login', () => {
  it('logs in with valid credentials', async () => {
    const user = await createUser();
    const res = await request(app).post(`${api}/login`).send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(user.email);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });

  it('rejects a wrong password with 401', async () => {
    const user = await createUser();
    const res = await request(app).post(`${api}/login`).send({ email: user.email, password: 'Wrong12345' });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Invalid email or password', errors: [] });
  });

  it('rejects an unknown email with the same 401 message', async () => {
    const res = await request(app).post(`${api}/login`).send({ email: 'nobody@example.com', password: 'Whatever123' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('rejects disabled accounts with 403', async () => {
    const user = await createUser({ isActive: false });
    const res = await request(app).post(`${api}/login`).send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('blocks NoSQL operator injection', async () => {
    await createUser();
    const res = await request(app).post(`${api}/login`).send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(422);
  });
});

describe('JWT authentication', () => {
  it('returns the current user for a valid token', async () => {
    const { user, accessToken } = await loginAs(app);
    const res = await request(app).get(`${api}/me`).set(bearer(accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data.user._id).toBe(String(user._id));
  });

  it('rejects requests without a token', async () => {
    const res = await request(app).get(`${api}/me`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Authentication token is missing');
  });

  it('rejects a malformed token', async () => {
    const res = await request(app).get(`${api}/me`).set(bearer('not.a.jwt'));
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  it('rejects an expired token', async () => {
    const user = await createUser();
    const expired = jwt.sign(
      { role: user.role, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_ACCESS_SECRET,
      { subject: String(user._id), issuer: 'country-restapi' },
    );
    const res = await request(app).get(`${api}/me`).set(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Token has expired');
  });

  it('rejects a token signed with another secret', async () => {
    const user = await createUser();
    const forged = jwt.sign({ role: 'admin' }, 'another-secret-another-secret-another', {
      subject: String(user._id),
      issuer: 'country-restapi',
    });
    const res = await request(app).get(`${api}/me`).set(bearer(forged));
    expect(res.status).toBe(401);
  });

  it('rejects tokens of deleted users', async () => {
    const { user, accessToken } = await loginAs(app);
    await User.deleteOne({ _id: user._id });
    const res = await request(app).get(`${api}/me`).set(bearer(accessToken));
    expect(res.status).toBe(401);
  });
});

describe('refresh token rotation', () => {
  it('issues a new pair and revokes the old refresh token', async () => {
    const { refreshToken } = await loginAs(app);

    const first = await request(app).post(`${api}/refresh-token`).send({ refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.data.refreshToken).not.toBe(refreshToken);

    const old = await RefreshToken.findOne({ tokenHash: hashToken(refreshToken) });
    expect(old.revokedAt).toBeInstanceOf(Date);
  });

  it('accepts the refresh token from the httpOnly cookie', async () => {
    const user = await createUser();
    const agent = request.agent(app);
    await agent.post(`${api}/login`).send({ email: user.email, password: PASSWORD }).expect(200);
    const res = await agent.post(`${api}/refresh-token`);
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
  });

  it('detects reuse of a rotated token and revokes the whole family', async () => {
    const { refreshToken } = await loginAs(app);
    const rotated = await request(app).post(`${api}/refresh-token`).send({ refreshToken });
    const newToken = rotated.body.data.refreshToken;

    const reuse = await request(app).post(`${api}/refresh-token`).send({ refreshToken });
    expect(reuse.status).toBe(401);

    const afterReuse = await request(app).post(`${api}/refresh-token`).send({ refreshToken: newToken });
    expect(afterReuse.status).toBe(401);
  });

  it('rejects a missing or invalid refresh token', async () => {
    expect((await request(app).post(`${api}/refresh-token`).send({})).status).toBe(401);
    expect((await request(app).post(`${api}/refresh-token`).send({ refreshToken: 'garbage' })).status).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const { refreshToken } = await loginAs(app);
    const logout = await request(app).post(`${api}/logout`).send({ refreshToken });
    expect(logout.status).toBe(200);
    const res = await request(app).post(`${api}/refresh-token`).send({ refreshToken });
    expect(res.status).toBe(401);
  });
});

describe('password management', () => {
  it('forgot-password responds identically for unknown emails', async () => {
    const user = await createUser();
    const known = await request(app).post(`${api}/forgot-password`).send({ email: user.email });
    const unknown = await request(app).post(`${api}/forgot-password`).send({ email: 'ghost@example.com' });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body.message).toBe(unknown.body.message);

    const stored = await User.findById(user._id).select('+passwordResetToken +passwordResetExpires');
    expect(stored.passwordResetToken).toEqual(expect.any(String));
    expect(stored.passwordResetExpires.getTime()).toBeGreaterThan(Date.now());
  });

  it('resets the password with a valid token and revokes sessions', async () => {
    const { user, refreshToken } = await loginAs(app);
    const token = 'known-reset-token';
    await User.updateOne(
      { _id: user._id },
      { passwordResetToken: hashToken(token), passwordResetExpires: new Date(Date.now() + 60_000) },
    );

    const res = await request(app).post(`${api}/reset-password`).send({ token, password: 'BrandNew123' });
    expect(res.status).toBe(200);

    expect((await request(app).post(`${api}/login`).send({ email: user.email, password: PASSWORD })).status).toBe(401);
    expect((await request(app).post(`${api}/login`).send({ email: user.email, password: 'BrandNew123' })).status).toBe(200);
    expect((await request(app).post(`${api}/refresh-token`).send({ refreshToken })).status).toBe(401);

    const reused = await request(app).post(`${api}/reset-password`).send({ token, password: 'Another123' });
    expect(reused.status).toBe(400);
  });

  it('rejects an expired reset token', async () => {
    const user = await createUser();
    await User.updateOne(
      { _id: user._id },
      { passwordResetToken: hashToken('expired'), passwordResetExpires: new Date(Date.now() - 1000) },
    );
    const res = await request(app).post(`${api}/reset-password`).send({ token: 'expired', password: 'BrandNew123' });
    expect(res.status).toBe(400);
  });

  it('changes the password when the current one is correct', async () => {
    const { user, accessToken, refreshToken } = await loginAs(app);

    const wrong = await request(app)
      .patch(`${api}/change-password`)
      .set(bearer(accessToken))
      .send({ currentPassword: 'Wrong12345', newPassword: 'Changed123' });
    expect(wrong.status).toBe(401);

    const res = await request(app)
      .patch(`${api}/change-password`)
      .set(bearer(accessToken))
      .send({ currentPassword: PASSWORD, newPassword: 'Changed123' });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();

    expect((await request(app).post(`${api}/refresh-token`).send({ refreshToken })).status).toBe(401);
    expect((await request(app).post(`${api}/login`).send({ email: user.email, password: 'Changed123' })).status).toBe(200);
  });
});

describe('email verification', () => {
  it('verifies the email with a valid token', async () => {
    const user = await createUser({ isEmailVerified: false });
    await User.updateOne(
      { _id: user._id },
      { emailVerificationToken: hashToken('verify-me'), emailVerificationExpires: new Date(Date.now() + 60_000) },
    );
    const res = await request(app).post(`${api}/verify-email`).send({ token: 'verify-me' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.isEmailVerified).toBe(true);
  });

  it('rejects an invalid verification token', async () => {
    const res = await request(app).post(`${api}/verify-email`).send({ token: 'nope' });
    expect(res.status).toBe(400);
  });
});

describe('PATCH /auth/me', () => {
  it('updates allowed profile fields only', async () => {
    const { accessToken } = await loginAs(app);
    const res = await request(app).patch(`${api}/me`).set(bearer(accessToken)).send({ name: 'Renamed User', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ name: 'Renamed User', role: 'user' });
  });

  it('rejects an empty update', async () => {
    const { accessToken } = await loginAs(app);
    const res = await request(app).patch(`${api}/me`).set(bearer(accessToken)).send({});
    expect(res.status).toBe(422);
  });
});

describe('phone on PATCH /auth/me', () => {
  it('is null at first, then saves and removes the phone number', async () => {
    const { accessToken } = await loginAs(app);
    const patch = (phone) => request(app).patch(`${api}/me`).set(bearer(accessToken)).send({ phone });
    const saved = async () => (await request(app).get(`${api}/me`).set(bearer(accessToken))).body.data.user.phone;
    expect(await saved()).toBeNull();

    expect((await patch(' +976 9911-2233 ')).status).toBe(200);
    expect(await saved()).toBe('+976 9911-2233');

    for (const bad of ['', '12345', 'call me', '1234567890123456', 99112233]) {
      const res = await patch(bad);
      expect(res.status).toBe(422);
      expect(res.body.errors[0].field).toBe('body.phone');
    }
    expect(await saved()).toBe('+976 9911-2233');

    expect((await patch(null)).status).toBe(200);
    expect(await saved()).toBeNull();
  });
});

describe('address on PATCH /auth/me', () => {
  const address = { streetAddress: '1 Main Street', aptSuite: 'Apt 4B', city: 'Boston', state: 'MA', zipCode: '02108', country: 'us' };

  it('is null at first, then saves, replaces and removes the address', async () => {
    const { accessToken } = await loginAs(app);
    const patch = (body) => request(app).patch(`${api}/me`).set(bearer(accessToken)).send(body);
    const saved = async () => (await request(app).get(`${api}/me`).set(bearer(accessToken))).body.data.user.address;
    expect(await saved()).toBeNull();

    expect((await patch({ address })).status).toBe(200);
    expect(await saved()).toEqual({ ...address, country: 'US' });

    // Changing another field leaves the address alone.
    await patch({ name: 'Renamed User' });
    expect(await saved()).toEqual({ ...address, country: 'US' });

    // A new address must not keep the old apartment, state or zip code.
    const moved = { streetAddress: '5 Peace Avenue', city: 'Ulaanbaatar', country: 'MN' };
    expect((await patch({ address: moved })).status).toBe(200);
    expect(await saved()).toEqual(moved);

    expect((await patch({ address: null })).status).toBe(200);
    expect(await saved()).toBeNull();
  });

  it('rejects an incomplete address or a bad country code', async () => {
    const { accessToken } = await loginAs(app);
    const res = await request(app)
      .patch(`${api}/me`)
      .set(bearer(accessToken))
      .send({ address: { streetAddress: '1 Main Street', country: 'USA' } });
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['body.address.city', 'body.address.country']);
  });
});

describe('refresh token source precedence', () => {
  it('prefers a token in the body over a stale cookie', async () => {
    const agent = request.agent(app);
    const other = await createUser();
    // The agent's cookie jar now holds `other`'s refresh token.
    await agent.post(`${api}/login`).send({ email: other.email, password: PASSWORD }).expect(200);

    const { refreshToken } = await loginAs(app);
    await agent.post(`${api}/logout`).send({ refreshToken }).expect(200);

    expect((await request(app).post(`${api}/refresh-token`).send({ refreshToken })).status).toBe(401);
  });
});
