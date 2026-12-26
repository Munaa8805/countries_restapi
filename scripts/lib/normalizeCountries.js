/**
 * Converts country records in the REST Countries-like source format
 * (data/countries.json) into documents for the Country model.
 */

// Maps a source continent name to the model's `region` value.
const REGION_BY_CONTINENT = {
  Africa: 'Africa',
  Antarctica: 'Antarctic',
  Asia: 'Asia',
  Europe: 'Europe',
  'North America': 'Americas',
  'South America': 'Americas',
  Oceania: 'Oceania',
};

/** ISO alpha-2 codes for records whose flag is not hosted on flagcdn.com. */
const CODE_OVERRIDES = {
  Afghanistan: 'AF',
};

// Extracts the 2-letter country code from a flagcdn.com flag URL.
const FLAGCDN_CODE = /flagcdn\.com\/(?:w\d+\/)?([a-z]{2})\.(?:png|svg)$/i;

/**
 * Works out a record's ISO alpha-2 code from an override or its flagcdn.com URL.
 * @param {object} raw - Source record.
 * @returns {string|null} Uppercase code, or null if none can be derived.
 */
export function deriveCode(raw) {
  // Hard-coded code for this country, if any.
  const override = CODE_OVERRIDES[raw.name?.common];
  if (override) return override;
  // Regex match on the flag URL; group 1 is the code.
  const match = (raw.flags?.png || raw.flags?.svg || '').match(FLAGCDN_CODE);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Returns a copy of the object without keys whose value is undefined.
 * @param {object} object
 * @returns {object}
 */
const withoutUndefined = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

/**
 * Keeps only four-digit-year keys with finite numeric values.
 * @param {object|undefined} yearlyData - Source { year: value } map.
 * @returns {object|undefined} Cleaned map, or undefined if nothing is left.
 */
function toYearlyData(yearlyData) {
  if (!yearlyData || typeof yearlyData !== 'object') return undefined;
  // Valid [year, value] pairs.
  const entries = Object.entries(yearlyData).filter(([year, value]) => /^\d{4}$/.test(year) && Number.isFinite(value));
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * Maps one source record onto the Country model's shape.
 * @param {object} raw - Source record.
 * @param {string} code - ISO alpha-2 code from deriveCode().
 * @returns {object} Country document fields.
 */
export function toCountryDocument(raw, code) {
  // Continents list (the first one determines the region).
  const continents = raw.continents ?? [];
  // Non-empty capital names.
  const capitals = (raw.capital ?? []).filter(Boolean);

  return withoutUndefined({
    _id: raw._id,
    name: raw.name.common.trim(),
    officialName: raw.name.official?.trim(),
    code,
    // A few countries have several capitals (e.g. South Africa); keep them all so search finds each one.
    capital: capitals.length ? capitals.join(', ') : undefined,
    region: REGION_BY_CONTINENT[continents[0]],
    continents,
    population: raw.population ?? 0,
    area: raw.area,
    languages: Object.values(raw.languages ?? {}),
    currencies: Object.entries(raw.currencies ?? {}).map(([currencyCode, currency]) =>
      withoutUndefined({ code: currencyCode, name: currency.name, symbol: currency.symbol?.trim() || undefined }),
    ),
    borders: raw.borders ?? [],
    nativeNames: Object.entries(raw.name.nativeName ?? {}).map(([language, names]) => ({
      language,
      official: names.official?.trim(),
      common: names.common?.trim(),
    })),
    yearlyData: toYearlyData(raw.yearlyData),
    // Left undefined when the source has none, so re-seeding does not wipe destinations added through the API.
    touristDestinations: raw.touristDestinations?.map(({ name, description }) =>
      withoutUndefined({ name: name?.trim(), description: description?.trim() || undefined }),
    ),
    isIndependent: typeof raw.independent === 'boolean' ? raw.independent : undefined,
    flag: raw.flags?.png ? withoutUndefined({ url: raw.flags.png, svg: raw.flags.svg || undefined, alt: raw.flags.alt || undefined }) : null,
  });
}

/**
 * Normalizes the whole dataset.
 * Incomplete rows without a flag/code (e.g. "Czech Republic") are duplicates of complete
 * records with the same official name: their yearlyData is merged into that record
 * (existing years win) instead of creating a second country.
 *
 * @param {object[]} records - Raw source records.
 * @returns {{ countries: object[], merged: string[], skipped: string[] }}
 */
export function normalizeCountries(records) {
  // Records with a derivable ISO code, paired with that code.
  const complete = [];
  // Records without a code (candidates for merging).
  const incomplete = [];
  for (const raw of records) {
    const code = deriveCode(raw);
    if (code) complete.push({ raw, code });
    else incomplete.push(raw);
  }

  // Complete records indexed by lowercase official name.
  const byOfficialName = new Map(complete.map((entry) => [entry.raw.name.official?.toLowerCase(), entry]));
  // Extra yearly data to merge in, keyed by ISO code.
  const extraYearlyData = new Map();
  // Log lines describing merged and skipped records.
  const merged = [];
  const skipped = [];

  for (const raw of incomplete) {
    // Complete record this incomplete one duplicates, if any.
    const target = byOfficialName.get(raw.name?.official?.toLowerCase()) ?? byOfficialName.get(raw.name?.common?.toLowerCase());
    if (!target) {
      skipped.push(`${raw.name?.common ?? raw._id}: no ISO code and no matching country`);
      continue;
    }
    extraYearlyData.set(target.code, { ...raw.yearlyData, ...extraYearlyData.get(target.code) });
    merged.push(`${raw.name.common} -> ${target.raw.name.common}`);
  }

  // Final model-ready documents.
  const countries = [];
  for (const { raw, code } of complete) {
    // Document built from this record.
    const document = toCountryDocument(raw, code);
    // Yearly data merged in from duplicate records.
    const extra = toYearlyData(extraYearlyData.get(code));
    if (extra) document.yearlyData = { ...extra, ...document.yearlyData };
    if (!document.region) {
      skipped.push(`${document.name}: unknown continent "${raw.continents?.[0]}"`);
      continue;
    }
    countries.push(document);
  }

  return { countries, merged, skipped };
}
