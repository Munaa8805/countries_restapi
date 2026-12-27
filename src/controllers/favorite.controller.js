import * as favoriteService from '../services/favorite.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /favorites: the current user's favorite products. */
export const listFavorites = asyncHandler(async (req, res) => {
  const { items, pagination } = await favoriteService.listFavorites(req.user._id, req.validated.query);
  return ApiResponse.ok(res, items, 'Favorites retrieved successfully', pagination);
});

/** PUT /favorites/:productId: marks a product as a favorite. */
export const addFavorite = asyncHandler(async (req, res) => {
  await favoriteService.addFavorite(req.user._id, req.validated.params.productId);
  return ApiResponse.noContent(res);
});

/** DELETE /favorites/:productId: unmarks a product. */
export const removeFavorite = asyncHandler(async (req, res) => {
  await favoriteService.removeFavorite(req.user._id, req.validated.params.productId);
  return ApiResponse.noContent(res);
});
