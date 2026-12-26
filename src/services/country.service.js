import mongoose from 'mongoose';
import { Country } from '../models/country.model.js';
import { ApiError } from '../utils/ApiError.js';
import { containsRegex, escapeRegex, paginate, parseFields, parseSort } from '../utils/query.js';
import { SELECTABLE_COUNTRY_FIELDS, SORTABLE_COUNTRY_FIELDS } from '../validators/country.validator.js';
import { removeImage, removeImages, uploadImage, uploadImages } from './storage/index.js';

/** Maximum number of gallery images per country. */
export const MAX_COUNTRY_IMAGES = 10;
// User fields shown when populating createdBy / updatedBy.
const AUTHOR_FIELDS = 'name email role';

/**
 * Builds a `$gte/$lte` range; marked trusted because the global sanitizeFilter would otherwise neutralise it.
 * @param {number|undefined} min
 * @param {number|undefined} max
 * @returns {object|undefined} Range condition, or undefined if neither bound is set.
 */
function range(min, max) {
  if (min === undefined && max === undefined) return undefined;
  // The Mongo range condition being built.
  const condition = {};
  if (min !== undefined) condition.$gte = min;
  if (max !== undefined) condition.$lte = max;
  return mongoose.trusted(condition);
}

/**
 * Turns validated list query params into a MongoDB filter.
 * @param {object} query - Validated query from listCountriesSchema.
 * @returns {object} Mongo filter.
 */
function buildFilter(query) {
  // Filter accumulated from the provided query params.
  const filter = {};
  if (query.region) filter.region = query.region;
  if (query.continent) filter.continents = query.continent;
  if (query.border) filter.borders = query.border;
  if (query.subregion) filter.subregion = containsRegex(query.subregion);
  if (query.language) filter.languages = containsRegex(query.language);
  if (query.currency) filter['currencies.code'] = query.currency;
  if (query.independent !== undefined) filter.isIndependent = query.independent;

  // Population and area range conditions.
  const population = range(query.populationMin, query.populationMax);
  if (population) filter.population = population;
  const area = range(query.areaMin, query.areaMax);
  if (area) filter.area = area;

  if (query.search) {
    // Case-insensitive "contains" pattern for the search text.
    const pattern = containsRegex(query.search);
    filter.$or = [{ name: pattern }, { officialName: pattern }, { capital: pattern }, { code: query.search.toUpperCase() }];
  }
  return filter;
}

/**
 * Lists countries with filtering, sorting, field selection and pagination.
 * @param {object} query - Validated query params.
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listCountries(query) {
  return paginate(Country, buildFilter(query), {
    page: query.page,
    limit: query.limit,
    sort: parseSort(query.sort, SORTABLE_COUNTRY_FIELDS, { name: 1 }),
    select: parseFields(query.fields, SELECTABLE_COUNTRY_FIELDS),
  });
}

/**
 * Loads a country by id or throws 404.
 * @param {string} id
 * @param {{populate?: boolean}} [options] - Populate author details when true.
 * @returns {Promise<object>} Country document.
 */
export async function getCountryById(id, { populate = false } = {}) {
  // Find query, optionally extended with author population.
  const query = Country.findById(id);
  if (populate) query.populate('createdBy updatedBy', AUTHOR_FIELDS);
  // The country, or null if not found.
  const country = await query;
  if (!country) throw ApiError.notFound('Country not found');
  return country;
}

/**
 * Loads a country by ISO alpha-2 or alpha-3 code or throws 404.
 * @param {string} code - Uppercase 2- or 3-letter code.
 * @returns {Promise<object>} Country document.
 */
export async function getCountryByCode(code) {
  // Which code field to match, based on the code's length.
  const field = code.length === 2 ? 'code' : 'code3';
  // The country, or null if not found.
  const country = await Country.findOne({ [field]: code }).populate('createdBy updatedBy', AUTHOR_FIELDS);
  if (!country) throw ApiError.notFound('Country not found');
  return country;
}

/**
 * Case-insensitive exact-match regex (used for name uniqueness).
 * @param {string} value
 * @returns {RegExp}
 */
const exactMatch = (value) => new RegExp(`^${escapeRegex(value)}$`, 'i');

/**
 * Throws 409 listing every field (name, code, code3) that another country already uses.
 * @param {{name?: string, code?: string, code3?: string}} data - Values to check.
 * @param {any} [excludeId] - Id of the country being updated, so it does not conflict with itself.
 */
async function assertUnique({ name, code, code3 }, excludeId) {
  // One uniqueness check per provided field.
  const checks = [
    name && { field: 'name', filter: { name: exactMatch(name) } },
    code && { field: 'code', filter: { code } },
    code3 && { field: 'code3', filter: { code3 } },
  ].filter(Boolean);

  // Fields found to be already taken.
  const errors = [];
  for (const { field, filter } of checks) {
    if (excludeId) filter._id = mongoose.trusted({ $ne: excludeId });
    if (await Country.exists(filter)) errors.push({ field, message: `${field} already exists` });
  }
  if (errors.length) throw ApiError.conflict('Country already exists', errors);
}

/**
 * Creates a country after checking uniqueness.
 * @param {object} data - Validated country fields.
 * @param {any} userId - Id of the user creating it.
 * @returns {Promise<object>} The new country.
 */
export async function createCountry(data, userId) {
  await assertUnique(data);
  return Country.create({ ...data, createdBy: userId, updatedBy: userId });
}

/**
 * PUT: replaces every editable field; images and authorship are preserved.
 * @param {string} id
 * @param {object} data - Complete validated country.
 * @param {any} userId - Id of the user making the change.
 * @returns {Promise<object>} The saved country.
 */
export async function replaceCountry(id, data, userId) {
  // Existing country (throws 404 if missing).
  const country = await getCountryById(id);
  await assertUnique(data, country._id);
  country.overwrite({
    languages: [],
    currencies: [],
    timezones: [],
    continents: [],
    borders: [],
    nativeNames: [],
    touristDestinations: [],
    ...data,
    flag: country.flag,
    images: country.images,
    createdBy: country.createdBy,
    createdAt: country.createdAt,
    updatedBy: userId,
  });
  await country.save();
  return country;
}

/**
 * PATCH: updates only the provided fields.
 * @param {string} id
 * @param {object} data - Fields to change.
 * @param {any} userId - Id of the user making the change.
 * @returns {Promise<object>} The saved country.
 */
export async function updateCountry(id, data, userId) {
  // Existing country (throws 404 if missing).
  const country = await getCountryById(id);
  await assertUnique(data, country._id);
  country.set({ ...data, updatedBy: userId });
  await country.save();
  return country;
}

/**
 * Deletes a country, then its flag and gallery images from storage.
 * @param {string} id
 */
export async function deleteCountry(id) {
  // Country to delete (throws 404 if missing).
  const country = await getCountryById(id);
  await country.deleteOne();
  await removeImages([country.flag, ...country.images]);
}

/**
 * Replaces the flag; the old one is removed only once the new one is saved.
 * @param {string} id
 * @param {Express.Multer.File} file - Uploaded flag image.
 * @param {any} userId
 * @returns {Promise<object>} The saved country.
 */
export async function setFlag(id, file, userId) {
  // Country to update (throws 404 if missing).
  const country = await getCountryById(id);
  // Newly stored flag image { url, publicId }.
  const uploaded = await uploadImage(file, `countries/${country._id}/flag`);
  // Old flag, deleted after the new one is saved.
  const previous = country.flag;
  try {
    country.flag = uploaded;
    country.updatedBy = userId;
    await country.save();
  } catch (error) {
    await removeImage(uploaded);
    throw error;
  }
  if (previous) await removeImage(previous);
  return country;
}

/**
 * Adds gallery images, enforcing MAX_COUNTRY_IMAGES. Uploaded files are
 * removed again if the save fails.
 * @param {string} id
 * @param {Express.Multer.File[]} files
 * @param {any} userId
 * @returns {Promise<object>} The saved country.
 */
export async function addImages(id, files, userId) {
  // Country to update (throws 404 if missing).
  const country = await getCountryById(id);
  if (country.images.length + files.length > MAX_COUNTRY_IMAGES) {
    throw ApiError.badRequest(
      `A country can have at most ${MAX_COUNTRY_IMAGES} images (currently ${country.images.length})`,
    );
  }

  // Newly stored images [{ url, publicId }].
  const uploaded = await uploadImages(files, `countries/${country._id}/gallery`);
  try {
    country.images.push(...uploaded);
    country.updatedBy = userId;
    await country.save();
  } catch (error) {
    await removeImages(uploaded);
    throw error;
  }
  return country;
}

/**
 * Removes one gallery image from the country and from storage.
 * @param {string} id - Country id.
 * @param {string} imageId - Gallery image sub-document id.
 * @param {any} userId
 * @returns {Promise<object>} The saved country.
 */
export async function deleteImage(id, imageId, userId) {
  // Country to update (throws 404 if missing).
  const country = await getCountryById(id);
  // The gallery image sub-document, or null.
  const image = country.images.id(imageId);
  if (!image) throw ApiError.notFound('Image not found');

  // Copy of the image's storage details, kept for deletion after the save.
  const removed = { url: image.url, publicId: image.publicId };
  image.deleteOne();
  country.updatedBy = userId;
  await country.save();
  await removeImage(removed);
  return country;
}
