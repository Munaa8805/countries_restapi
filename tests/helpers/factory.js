import request from 'supertest';
import { ROLES } from '../../src/constants/index.js';
import { User } from '../../src/models/user.model.js';

export const PASSWORD = 'Password123';

let counter = 0;

export async function createUser(overrides = {}) {
  counter += 1;
  return User.create({
    name: `Test User ${counter}`,
    email: `user${counter}-${Date.now()}@example.com`,
    password: PASSWORD,
    role: ROLES.USER,
    isEmailVerified: true,
    ...overrides,
  });
}

/** Creates a user with the role and logs in; returns { user, accessToken, refreshToken }. */
export async function loginAs(app, role = ROLES.USER, overrides = {}) {
  const user = await createUser({ role, ...overrides });
  const res = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`Login failed in test helper: ${res.status} ${JSON.stringify(res.body)}`);
  return { user, accessToken: res.body.data.accessToken, refreshToken: res.body.data.refreshToken };
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export const countryPayload = (overrides = {}) => ({
  name: 'Mongolia',
  officialName: 'Mongolia',
  code: 'MN',
  code3: 'MNG',
  capital: 'Ulaanbaatar',
  region: 'Asia',
  subregion: 'Eastern Asia',
  population: 3398366,
  area: 1564110,
  languages: ['Mongolian'],
  currencies: [{ code: 'MNT', name: 'Mongolian tögrög', symbol: '₮' }],
  callingCode: '+976',
  timezones: ['UTC+08:00'],
  ...overrides,
});

/** Smallest valid PNG (1x1 transparent pixel). */
export const pngBuffer = () =>
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
