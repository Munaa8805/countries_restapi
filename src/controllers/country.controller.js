import * as countryService from '../services/country.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /countries: paginated, filterable country list. */
export const listCountries = asyncHandler(async (req, res) => {
  const { items, pagination } = await countryService.listCountries(req.validated.query);
  return ApiResponse.ok(res, items, 'Countries retrieved successfully', pagination);
});

/** GET /countries/:id: one country with its author details. */
export const getCountry = asyncHandler(async (req, res) => {
  const country = await countryService.getCountryById(req.validated.params.id, { populate: true });
  return ApiResponse.ok(res, country, 'Country retrieved successfully');
});

/** GET /countries/code/:code: one country by ISO alpha-2 or alpha-3 code. */
export const getCountryByCode = asyncHandler(async (req, res) => {
  const country = await countryService.getCountryByCode(req.validated.params.code);
  return ApiResponse.ok(res, country, 'Country retrieved successfully');
});

/** POST /countries: creates a country. */
export const createCountry = asyncHandler(async (req, res) => {
  const country = await countryService.createCountry(req.body, req.user._id);
  return ApiResponse.created(res, country, 'Country created successfully');
});

/** PUT /countries/:id: replaces all editable fields of a country. */
export const replaceCountry = asyncHandler(async (req, res) => {
  const country = await countryService.replaceCountry(req.validated.params.id, req.body, req.user._id);
  return ApiResponse.ok(res, country, 'Country replaced successfully');
});

/** PATCH /countries/:id: updates only the provided fields. */
export const updateCountry = asyncHandler(async (req, res) => {
  const country = await countryService.updateCountry(req.validated.params.id, req.body, req.user._id);
  return ApiResponse.ok(res, country, 'Country updated successfully');
});

/** DELETE /countries/:id: deletes a country and its stored images. */
export const deleteCountry = asyncHandler(async (req, res) => {
  await countryService.deleteCountry(req.validated.params.id);
  return ApiResponse.noContent(res);
});

/** PUT /countries/:id/flag: uploads and replaces the flag image. */
export const uploadFlag = asyncHandler(async (req, res) => {
  const country = await countryService.setFlag(req.validated.params.id, req.file, req.user._id);
  return ApiResponse.ok(res, country, 'Flag uploaded successfully');
});

/** POST /countries/:id/images: adds gallery images. */
export const uploadImages = asyncHandler(async (req, res) => {
  const country = await countryService.addImages(req.validated.params.id, req.files, req.user._id);
  return ApiResponse.created(res, country, 'Images uploaded successfully');
});

/** DELETE /countries/:id/images/:imageId: removes one gallery image. */
export const deleteImage = asyncHandler(async (req, res) => {
  // Country id and the gallery image's sub-document id.
  const { id, imageId } = req.validated.params;
  const country = await countryService.deleteImage(id, imageId, req.user._id);
  return ApiResponse.ok(res, country, 'Image deleted successfully');
});
