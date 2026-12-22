import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { Country } from '../src/models/country.model.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, countryPayload, loginAs, pngBuffer } from './helpers/factory.js';

const app = createApp();
const api = '/api/v1/countries';
const uploadDir = process.env.UPLOAD_DIR;
const fileFor = (image) => path.join(uploadDir, image.publicId);

let manager;
let country;

beforeAll(setupTestDatabase);
beforeEach(async () => {
  manager = await loginAs(app, ROLES.MANAGER);
  country = await Country.create(countryPayload());
});
afterEach(clearTestDatabase);
afterAll(async () => {
  await teardownTestDatabase();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

describe('country flag upload', () => {
  it('uploads a flag and replaces (and deletes) the previous one', async () => {
    const first = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', pngBuffer(), { filename: 'flag.png', contentType: 'image/png' });
    expect(first.status).toBe(200);
    const firstFlag = first.body.data.flag;
    expect(firstFlag.url).toMatch(/^http:\/\/localhost:5000\/uploads\/countries\/.+\.png$/);
    expect(fs.existsSync(fileFor(firstFlag))).toBe(true);

    const second = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', pngBuffer(), { filename: 'flag2.png', contentType: 'image/png' });
    expect(second.status).toBe(200);
    expect(second.body.data.flag.publicId).not.toBe(firstFlag.publicId);
    expect(fs.existsSync(fileFor(firstFlag))).toBe(false);
    expect(fs.existsSync(fileFor(second.body.data.flag))).toBe(true);
  });

  it('serves uploaded files statically', async () => {
    const res = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', pngBuffer(), { filename: 'flag.png', contentType: 'image/png' });
    const file = await request(app).get(`/uploads/${res.body.data.flag.publicId}`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
  });

  it('requires a file', async () => {
    const res = await request(app).put(`${api}/${country._id}/flag`).set(bearer(manager.accessToken));
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('No image file was uploaded');
  });

  it('rejects disallowed mime types', async () => {
    const res = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Unsupported file type/);
  });

  it('rejects files whose content is not really an image', async () => {
    const res = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', Buffer.from('<?php echo "pwned"; ?> padding'), { filename: 'evil.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid image/);
  });

  it('rejects files larger than the limit with 413', async () => {
    const big = Buffer.concat([pngBuffer(), Buffer.alloc(1.2 * 1024 * 1024)]);
    const res = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', big, { filename: 'big.png', contentType: 'image/png' });
    expect(res.status).toBe(413);
  });

  it('forbids regular users and returns 404 for unknown countries', async () => {
    const user = await loginAs(app, ROLES.USER);
    const forbidden = await request(app)
      .put(`${api}/${country._id}/flag`)
      .set(bearer(user.accessToken))
      .attach('flag', pngBuffer(), { filename: 'flag.png', contentType: 'image/png' });
    expect(forbidden.status).toBe(403);

    const missing = await request(app)
      .put(`${api}/507f1f77bcf86cd799439011/flag`)
      .set(bearer(manager.accessToken))
      .attach('flag', pngBuffer(), { filename: 'flag.png', contentType: 'image/png' });
    expect(missing.status).toBe(404);
  });
});

describe('country gallery images', () => {
  const attachTwo = (req) =>
    req
      .attach('images', pngBuffer(), { filename: 'a.png', contentType: 'image/png' })
      .attach('images', pngBuffer(), { filename: 'b.png', contentType: 'image/png' });

  it('uploads multiple images and deletes one', async () => {
    const res = await attachTwo(request(app).post(`${api}/${country._id}/images`).set(bearer(manager.accessToken)));
    expect(res.status).toBe(201);
    expect(res.body.data.images).toHaveLength(2);

    const [first] = res.body.data.images;
    const del = await request(app).delete(`${api}/${country._id}/images/${first._id}`).set(bearer(manager.accessToken));
    expect(del.status).toBe(200);
    expect(del.body.data.images).toHaveLength(1);
    expect(fs.existsSync(fileFor(first))).toBe(false);
  });

  it('rejects more files than allowed per request', async () => {
    let req = request(app).post(`${api}/${country._id}/images`).set(bearer(manager.accessToken));
    for (let i = 0; i < 4; i += 1) req = req.attach('images', pngBuffer(), { filename: `${i}.png`, contentType: 'image/png' });
    const res = await req;
    expect(res.status).toBe(400);
  });

  it('removes all images when the country is deleted', async () => {
    const res = await attachTwo(request(app).post(`${api}/${country._id}/images`).set(bearer(manager.accessToken)));
    const admin = await loginAs(app, ROLES.ADMIN);
    await request(app).delete(`${api}/${country._id}`).set(bearer(admin.accessToken)).expect(204);
    for (const image of res.body.data.images) expect(fs.existsSync(fileFor(image))).toBe(false);
  });

  it('returns 404 for an unknown image id', async () => {
    const res = await request(app)
      .delete(`${api}/${country._id}/images/507f1f77bcf86cd799439011`)
      .set(bearer(manager.accessToken));
    expect(res.status).toBe(404);
  });
});

describe('user avatar', () => {
  it('uploads and replaces the avatar', async () => {
    const user = await loginAs(app, ROLES.USER);
    const first = await request(app)
      .patch('/api/v1/auth/me/avatar')
      .set(bearer(user.accessToken))
      .attach('avatar', pngBuffer(), { filename: 'me.png', contentType: 'image/png' });
    expect(first.status).toBe(200);
    expect(first.body.data.user.avatar.url).toMatch(/\/uploads\/avatars\//);

    const second = await request(app)
      .patch('/api/v1/auth/me/avatar')
      .set(bearer(user.accessToken))
      .attach('avatar', pngBuffer(), { filename: 'me2.png', contentType: 'image/png' });
    expect(second.status).toBe(200);
    expect(fs.existsSync(fileFor(first.body.data.user.avatar))).toBe(false);
  });
});
