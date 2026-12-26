import request from 'supertest';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/constants/index.js';
import { Country } from '../src/models/country.model.js';
import { clearTestDatabase, setupTestDatabase, teardownTestDatabase } from './helpers/db.js';
import { bearer, countryPayload, loginAs } from './helpers/factory.js';

const app = createApp();
const api = '/api/v1/countries';

beforeAll(setupTestDatabase);
afterEach(clearTestDatabase);
afterAll(teardownTestDatabase);

const SAMPLE = [
  countryPayload(),
  countryPayload({ name: 'Japan', officialName: 'Japan', code: 'JP', code3: 'JPN', capital: 'Tokyo', population: 123740000, area: 377930, currencies: [{ code: 'JPY', name: 'Yen' }], languages: ['Japanese'] }),
  countryPayload({ name: 'Germany', officialName: 'Federal Republic of Germany', code: 'DE', code3: 'DEU', capital: 'Berlin', region: 'Europe', subregion: 'Western Europe', population: 83500000, area: 357114, currencies: [{ code: 'EUR', name: 'Euro' }], languages: ['German'] }),
  countryPayload({ name: 'France', officialName: 'French Republic', code: 'FR', code3: 'FRA', capital: 'Paris', region: 'Europe', subregion: 'Western Europe', population: 68400000, area: 551695, currencies: [{ code: 'EUR', name: 'Euro' }], languages: ['French'] }),
  countryPayload({ name: 'Kenya', officialName: 'Republic of Kenya', code: 'KE', code3: 'KEN', capital: 'Nairobi', region: 'Africa', subregion: 'Eastern Africa', population: 56400000, area: 580367, currencies: [{ code: 'KES', name: 'Shilling' }], languages: ['English', 'Swahili'] }),
];

const seed = () => Country.insertMany(SAMPLE);

describe('GET /countries (public)', () => {
  beforeEach(seed);

  it('lists countries with pagination metadata, sorted by name by default', async () => {
    const res = await request(app).get(`${api}?limit=2`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, message: 'Countries retrieved successfully' });
    expect(res.body.data.map((c) => c.name)).toEqual(['France', 'Germany']);
    expect(res.body.pagination).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3, hasNextPage: true, hasPrevPage: false });
  });

  it('returns the requested page', async () => {
    const res = await request(app).get(`${api}?limit=2&page=3`);
    expect(res.body.data.map((c) => c.name)).toEqual(['Mongolia']);
    expect(res.body.pagination.hasNextPage).toBe(false);
  });

  it('filters by region and population range', async () => {
    const europe = await request(app).get(`${api}?region=Europe`);
    expect(europe.body.data.map((c) => c.code).sort()).toEqual(['DE', 'FR']);

    const big = await request(app).get(`${api}?populationMin=60000000&populationMax=100000000`);
    expect(big.body.data.map((c) => c.code).sort()).toEqual(['DE', 'FR']);
  });

  it('filters by continent and border', async () => {
    await Country.updateOne({ code: 'MN' }, { continents: ['Asia'], borders: ['CHN', 'RUS'] });
    await Country.updateOne({ code: 'DE' }, { continents: ['Europe'], borders: ['FRA', 'POL'] });

    expect((await request(app).get(`${api}?continent=Asia`)).body.data.map((c) => c.code)).toEqual(['MN']);
    expect((await request(app).get(`${api}?border=fra`)).body.data.map((c) => c.code)).toEqual(['DE']);
    expect((await request(app).get(`${api}?continent=Atlantis`)).status).toBe(422);
  });

  it('filters by currency and language', async () => {
    const euro = await request(app).get(`${api}?currency=eur`);
    expect(euro.body.pagination.total).toBe(2);
    const swahili = await request(app).get(`${api}?language=swahili`);
    expect(swahili.body.data.map((c) => c.code)).toEqual(['KE']);
  });

  it('searches by name, capital and code', async () => {
    expect((await request(app).get(`${api}?search=tok`)).body.data.map((c) => c.code)).toEqual(['JP']);
    expect((await request(app).get(`${api}?search=republic`)).body.pagination.total).toBe(3);
    expect((await request(app).get(`${api}?search=mn`)).body.data.map((c) => c.code)).toEqual(['MN']);
  });

  it('treats regex characters in search literally', async () => {
    const res = await request(app).get(`${api}?search=.*`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(0);
  });

  it('sorts by multiple fields and ignores unknown sort fields', async () => {
    const res = await request(app).get(`${api}?sort=-population`);
    expect(res.body.data[0].code).toBe('JP');
    const fallback = await request(app).get(`${api}?sort=password`);
    expect(fallback.body.data[0].name).toBe('France');
  });

  it('selects only the requested fields', async () => {
    const res = await request(app).get(`${api}?fields=name,code`);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(['_id', 'code', 'name']);
  });

  it('ignores empty query parameters', async () => {
    const res = await request(app).get(`${api}?region=&search=&page=`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(5);
  });

  it('validates query parameters', async () => {
    const res = await request(app).get(`${api}?region=Atlantis&page=0`);
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['query.region', 'query.page']));
    expect((await request(app).get(`${api}?populationMin=10&populationMax=5`)).status).toBe(422);
  });
});

describe('GET /countries/:id and /countries/code/:code', () => {
  it('returns a country by id and by ISO code', async () => {
    const [country] = await seed();
    const byId = await request(app).get(`${api}/${country._id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.data.name).toBe('Mongolia');

    expect((await request(app).get(`${api}/code/mn`)).body.data.code).toBe('MN');
    expect((await request(app).get(`${api}/code/MNG`)).body.data.code).toBe('MN');
  });

  it('returns 404 for unknown countries', async () => {
    const res = await request(app).get(`${api}/507f1f77bcf86cd799439011`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: 'Country not found', errors: [] });
    expect((await request(app).get(`${api}/code/ZZ`)).status).toBe(404);
  });
});

describe('country writes', () => {
  it('requires authentication to create', async () => {
    expect((await request(app).post(api).send(countryPayload())).status).toBe(401);
  });

  it('forbids regular users from creating', async () => {
    const { accessToken } = await loginAs(app, ROLES.USER);
    expect((await request(app).post(api).set(bearer(accessToken)).send(countryPayload())).status).toBe(403);
  });

  it('lets a manager create a country and records the author', async () => {
    const { user, accessToken } = await loginAs(app, ROLES.MANAGER);
    const res = await request(app).post(api).set(bearer(accessToken)).send(countryPayload({ code: 'mn' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name: 'Mongolia', code: 'MN', createdBy: String(user._id) });

    const detail = await request(app).get(`${api}/${res.body.data._id}`);
    expect(detail.body.data.createdBy).toMatchObject({ name: user.name, role: 'manager' });
    expect(detail.body.data.createdBy.password).toBeUndefined();
  });

  it('validates the body', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const res = await request(app)
      .post(api)
      .set(bearer(accessToken))
      .send({ name: 'X', code: 'TOO-LONG', region: 'Mars', population: -1 });
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(['body.name', 'body.code', 'body.region', 'body.population']),
    );
  });

  it('rejects duplicates with 409', async () => {
    const { accessToken } = await loginAs(app, ROLES.ADMIN);
    await request(app).post(api).set(bearer(accessToken)).send(countryPayload()).expect(201);
    const res = await request(app).post(api).set(bearer(accessToken)).send(countryPayload({ name: 'mongolia', code3: 'XXX' }));
    expect(res.status).toBe(409);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(['code', 'name']);
  });

  it('PATCH updates only the given fields', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [country] = await seed();
    const res = await request(app).patch(`${api}/${country._id}`).set(bearer(accessToken)).send({ population: 3500000 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ population: 3500000, capital: 'Ulaanbaatar' });
  });

  it('accepts and returns the extended fields', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const res = await request(app)
      .post(api)
      .set(bearer(accessToken))
      .send(
        countryPayload({
          continents: ['Asia'],
          borders: ['chn', 'rus'],
          nativeNames: [{ language: 'mon', common: 'Монгол улс' }],
          yearlyData: { 2024: 23586, 2025: 25804 },
          touristDestinations: [{ name: 'Gobi Desert', description: 'Dunes and cliffs.' }],
        }),
      );
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      continents: ['Asia'],
      borders: ['CHN', 'RUS'],
      nativeNames: [{ language: 'mon', common: 'Монгол улс' }],
      yearlyData: { 2024: 23586, 2025: 25804 },
      touristDestinations: [{ name: 'Gobi Desert', description: 'Dunes and cliffs.' }],
    });

    // The field can be selected, is updatable with PATCH, and requires a name.
    const url = `${api}/${res.body.data._id}`;
    const listed = await request(app).get(`${api}?fields=name,touristDestinations`);
    expect(listed.body.data[0].touristDestinations).toEqual([{ name: 'Gobi Desert', description: 'Dunes and cliffs.' }]);
    const patched = await request(app).patch(url).set(bearer(accessToken)).send({ touristDestinations: [{ name: 'Khövsgöl Lake' }] });
    expect(patched.body.data.touristDestinations).toEqual([{ name: 'Khövsgöl Lake' }]);
    const unnamed = await request(app).patch(url).set(bearer(accessToken)).send({ touristDestinations: [{ description: 'No name' }] });
    expect(unnamed.status).toBe(422);

    const bad = await request(app)
      .post(api)
      .set(bearer(accessToken))
      .send(countryPayload({ code: 'XX', name: 'Bad', code3: 'XXX', yearlyData: { soon: 1 }, continents: ['Mars'] }));
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['body.continents.0']));
  });

  it('PATCH rejects an empty body and a conflicting code', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [mongolia] = await seed();
    expect((await request(app).patch(`${api}/${mongolia._id}`).set(bearer(accessToken)).send({})).status).toBe(422);
    expect((await request(app).patch(`${api}/${mongolia._id}`).set(bearer(accessToken)).send({ code: 'JP' })).status).toBe(409);
  });

  it('PUT replaces the document and clears omitted optional fields', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [country] = await seed();
    const res = await request(app)
      .put(`${api}/${country._id}`)
      .set(bearer(accessToken))
      .send({ name: 'Mongolia', code: 'MN', region: 'Asia', population: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Mongolia', population: 1 });
    expect(res.body.data.capital).toBeUndefined();
    expect(res.body.data.languages).toEqual([]);
  });

  it('PUT requires the full document', async () => {
    const { accessToken } = await loginAs(app, ROLES.MANAGER);
    const [country] = await seed();
    const res = await request(app).put(`${api}/${country._id}`).set(bearer(accessToken)).send({ population: 1 });
    expect(res.status).toBe(422);
  });

  it('only admins can delete', async () => {
    const [country] = await seed();
    const manager = await loginAs(app, ROLES.MANAGER);
    expect((await request(app).delete(`${api}/${country._id}`).set(bearer(manager.accessToken))).status).toBe(403);

    const admin = await loginAs(app, ROLES.ADMIN);
    expect((await request(app).delete(`${api}/${country._id}`).set(bearer(admin.accessToken))).status).toBe(204);
    expect((await request(app).get(`${api}/${country._id}`)).status).toBe(404);
  });
});
