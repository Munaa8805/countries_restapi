import fs from 'node:fs';
import { deriveCode, normalizeCountries } from '../scripts/lib/normalizeCountries.js';
import { Country } from '../src/models/country.model.js';

const source = (overrides = {}) => ({
  _id: '69cea34923564d6578ca95fc',
  flags: { png: 'https://flagcdn.com/w320/mn.png', svg: 'https://flagcdn.com/mn.svg', alt: 'Flag of Mongolia' },
  name: { common: 'Mongolia', official: 'Mongolia', nativeName: { mon: { official: 'Монгол улс', common: 'Монгол улс' } } },
  currencies: { MNT: { name: 'Mongolian tögrög', symbol: '₮' } },
  languages: { mon: 'Mongolian' },
  independent: true,
  capital: ['Ulan Bator'],
  borders: ['CHN', 'RUS'],
  area: 1564110,
  population: 3544835,
  continents: ['Asia'],
  yearlyData: { 2024: 23586, 2025: 25804 },
  touristDestinations: [{ name: ' Gobi Desert ', description: 'Dunes and cliffs.' }],
  ...overrides,
});

describe('normalizeCountries', () => {
  it('maps the source format onto the Country model', () => {
    const { countries } = normalizeCountries([source()]);
    expect(countries).toEqual([
      {
        _id: '69cea34923564d6578ca95fc',
        name: 'Mongolia',
        officialName: 'Mongolia',
        code: 'MN',
        capital: 'Ulan Bator',
        region: 'Asia',
        continents: ['Asia'],
        population: 3544835,
        area: 1564110,
        languages: ['Mongolian'],
        currencies: [{ code: 'MNT', name: 'Mongolian tögrög', symbol: '₮' }],
        borders: ['CHN', 'RUS'],
        nativeNames: [{ language: 'mon', official: 'Монгол улс', common: 'Монгол улс' }],
        yearlyData: { 2024: 23586, 2025: 25804 },
        touristDestinations: [{ name: 'Gobi Desert', description: 'Dunes and cliffs.' }],
        isIndependent: true,
        flag: { url: 'https://flagcdn.com/w320/mn.png', svg: 'https://flagcdn.com/mn.svg', alt: 'Flag of Mongolia' },
      },
    ]);
  });

  it('maps continents to regions and joins multiple capitals', () => {
    const { countries } = normalizeCountries([
      source({ name: { common: 'Brazil', official: 'Brazil' }, flags: { png: 'https://flagcdn.com/w320/br.png' }, continents: ['South America'] }),
      source({ name: { common: 'Bouvet', official: 'Bouvet' }, flags: { png: 'https://flagcdn.com/w320/bv.png' }, continents: ['Antarctica'], capital: [] }),
      source({ name: { common: 'South Africa', official: 'RSA' }, flags: { png: 'https://flagcdn.com/w320/za.png' }, capital: ['Pretoria', 'Cape Town'] }),
    ]);
    expect(countries.map((c) => [c.code, c.region, c.capital])).toEqual([
      ['BR', 'Americas', 'Ulan Bator'],
      ['BV', 'Antarctic', undefined],
      ['ZA', 'Asia', 'Pretoria, Cape Town'],
    ]);
  });

  it('derives codes from flagcdn URLs and the override list', () => {
    expect(deriveCode(source())).toBe('MN');
    expect(deriveCode({ name: { common: 'Afghanistan' }, flags: { png: 'https://upload.wikimedia.org/x.png' } })).toBe('AF');
    expect(deriveCode({ name: { common: 'X' }, flags: { png: '' } })).toBeNull();
  });

  it('merges incomplete duplicate rows into the matching country', () => {
    const czechia = source({ name: { common: 'Czechia', official: 'Czech Republic' }, flags: { png: 'https://flagcdn.com/w320/cz.png' }, yearlyData: undefined });
    const duplicate = { _id: 'x', name: { common: 'Czech Republic', official: 'Czech Republic' }, flags: { png: '' }, yearlyData: { 2024: 344931 } };
    const orphan = { _id: 'y', name: { common: 'Atlantis', official: 'Atlantis' }, flags: { png: '' } };

    const { countries, merged, skipped } = normalizeCountries([czechia, duplicate, orphan]);
    expect(countries).toHaveLength(1);
    expect(countries[0].yearlyData).toEqual({ 2024: 344931 });
    expect(merged).toEqual(['Czech Republic -> Czechia']);
    expect(skipped[0]).toMatch(/Atlantis/);
  });

  it('produces valid documents for every record in data/countries.json', async () => {
    const { data } = JSON.parse(fs.readFileSync('data/countries.json', 'utf8'));
    const { countries, skipped } = normalizeCountries(data);

    expect(skipped).toEqual([]);
    expect(countries).toHaveLength(data.length - 3);
    expect(new Set(countries.map((c) => c.code)).size).toBe(countries.length);
    expect(countries.filter((c) => !c.touristDestinations?.length)).toEqual([]);
    const failures = [];
    for (const doc of countries) {
      await new Country(doc).validate().catch((error) => failures.push(`${doc.name}: ${error.message}`));
    }
    expect(failures).toEqual([]);
  });
});
