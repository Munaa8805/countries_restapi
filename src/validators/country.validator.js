import { z } from 'zod';
import { CONTINENTS, REGIONS } from '../constants/index.js';
import { booleanQuery, idParamSchema, nonEmpty, objectId, paginationQuery } from './common.validator.js';

// A currency entry in a country body.
const currency = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Currency code must be 3 letters'),
  name: z.string().trim().min(1).max(80),
  symbol: z.string().trim().max(10).optional(),
});

// A native-language name entry in a country body.
const nativeName = z.object({
  language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/, 'language must be a 2-3 letter code'),
  official: z.string().trim().max(200).optional(),
  common: z.string().trim().max(200).optional(),
});

// A tourist destination entry in a country body.
const touristDestination = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).optional(),
});

// Validation rules for every editable country field (mirrors the Country model).
const countryFields = {
  name: z.string().trim().min(2).max(100),
  officialName: z.string().trim().max(200).optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'code must be an ISO 3166-1 alpha-2 code'),
  code3: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'code3 must be an ISO 3166-1 alpha-3 code').optional(),
  capital: z.string().trim().max(100).optional(),
  region: z.enum(REGIONS),
  continents: z.array(z.enum(CONTINENTS)).max(7).optional(),
  subregion: z.string().trim().max(100).optional(),
  population: z.number().int().min(0).optional(),
  area: z.number().min(0).optional(),
  languages: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  currencies: z.array(currency).max(10).optional(),
  callingCode: z.string().trim().regex(/^\+\d{1,4}$/, 'callingCode must look like +976').optional(),
  timezones: z.array(z.string().trim().min(1).max(20)).max(50).optional(),
  borders: z.array(z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'borders must be ISO alpha-3 codes')).max(30).optional(),
  nativeNames: z.array(nativeName).max(30).optional(),
  yearlyData: z.record(z.string().regex(/^\d{4}$/, 'yearlyData keys must be years'), z.number().min(0)).optional(),
  touristDestinations: z.array(touristDestination).max(50).optional(),
  isIndependent: z.boolean().optional(),
};

// Complete country body (used for create and full replace).
const fullCountry = z.object(countryFields);

/** Fields clients may sort the country list by. */
export const SORTABLE_COUNTRY_FIELDS = ['name', 'code', 'capital', 'region', 'population', 'area', 'createdAt', 'updatedAt'];

/** Fields clients may request with `?fields=`. */
export const SELECTABLE_COUNTRY_FIELDS = [
  ...Object.keys(countryFields),
  'flag',
  'images',
  'createdBy',
  'updatedBy',
  'createdAt',
  'updatedAt',
];

/** GET /countries: pagination, field selection and filters; min must not exceed max. */
export const listCountriesSchema = {
  query: z
    .object({
      ...paginationQuery,
      fields: z.string().trim().max(300).optional(),
      region: z.enum(REGIONS).optional(),
      continent: z.enum(CONTINENTS).optional(),
      border: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'border must be an ISO alpha-3 code').optional(),
      subregion: z.string().trim().max(100).optional(),
      language: z.string().trim().max(60).optional(),
      currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
      independent: booleanQuery.optional(),
      populationMin: z.coerce.number().min(0).optional(),
      populationMax: z.coerce.number().min(0).optional(),
      areaMin: z.coerce.number().min(0).optional(),
      areaMax: z.coerce.number().min(0).optional(),
    })
    .refine((q) => q.populationMin === undefined || q.populationMax === undefined || q.populationMin <= q.populationMax, {
      message: 'populationMin must be less than or equal to populationMax',
      path: ['populationMin'],
    })
    .refine((q) => q.areaMin === undefined || q.areaMax === undefined || q.areaMin <= q.areaMax, {
      message: 'areaMin must be less than or equal to areaMax',
      path: ['areaMin'],
    }),
};

/** Routes with a country `:id` param. */
export const countryIdSchema = { params: idParamSchema };

/** GET /countries/code/:code: an alpha-2 or alpha-3 code. */
export const countryCodeSchema = {
  params: z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,3}$/, 'Invalid country code') }),
};

/** POST /countries: a complete country. */
export const createCountrySchema = { body: fullCountry };

/** PUT /countries/:id: a complete replacement country. */
export const replaceCountrySchema = { params: idParamSchema, body: fullCountry };

/** PATCH /countries/:id: any subset of fields (at least one). */
export const updateCountrySchema = { params: idParamSchema, body: nonEmpty(fullCountry.partial()) };

/** DELETE /countries/:id/images/:imageId. */
export const countryImageSchema = { params: z.object({ id: objectId, imageId: objectId }) };
