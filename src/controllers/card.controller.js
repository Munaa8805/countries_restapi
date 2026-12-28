import * as cardService from '../services/card.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /cards: the current user's saved cards. */
export const listCards = asyncHandler(async (req, res) => {
  const cards = await cardService.listCards(req.user._id);
  return ApiResponse.ok(res, cards, 'Cards retrieved successfully');
});

/** GET /cards/:id: one of the current user's cards. */
export const getCard = asyncHandler(async (req, res) => {
  const card = await cardService.getCard(req.user._id, req.validated.params.id);
  return ApiResponse.ok(res, card, 'Card retrieved successfully');
});

/** POST /cards: saves a card. */
export const createCard = asyncHandler(async (req, res) => {
  const card = await cardService.createCard(req.user._id, req.body);
  return ApiResponse.created(res, card, 'Card saved successfully');
});

/** PATCH /cards/:id: updates a card or makes it the default. */
export const updateCard = asyncHandler(async (req, res) => {
  const card = await cardService.updateCard(req.user._id, req.validated.params.id, req.body);
  return ApiResponse.ok(res, card, 'Card updated successfully');
});

/** DELETE /cards/:id: removes a card. */
export const deleteCard = asyncHandler(async (req, res) => {
  await cardService.deleteCard(req.user._id, req.validated.params.id);
  return ApiResponse.noContent(res);
});
