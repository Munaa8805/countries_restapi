import mongoose from 'mongoose';
import { MAX_SAVED_CARDS } from '../constants/index.js';
import { Card } from '../models/card.model.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Saves a card, refusing expired dates and cards the user already has.
 * @param {object} card - Card document.
 */
async function saveCard(card) {
  if (card.isExpired) throw ApiError.validation([{ field: 'body.expMonth', message: 'Card has expired' }]);
  try {
    await card.save();
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('This card is already saved');
    throw error;
  }
}

/**
 * Makes one card the user's only default.
 * @param {any} userId
 * @param {any} cardId
 */
async function makeDefault(userId, cardId) {
  await Card.updateMany({ user: userId, _id: mongoose.trusted({ $ne: cardId }), isDefault: true }, { isDefault: false });
  try {
    await Card.updateOne({ _id: cardId, user: userId }, { isDefault: true });
  } catch (error) {
    // Another request set a different default at the same moment.
    if (error.code === 11000) throw ApiError.conflict('Your default card was just changed. Please try again');
    throw error;
  }
}

/**
 * Lists the user's cards, default first, then newest.
 * @param {any} userId
 * @returns {Promise<object[]>}
 */
export function listCards(userId) {
  return Card.find({ user: userId }).sort({ isDefault: -1, createdAt: -1, _id: -1 });
}

/**
 * Loads one of the user's cards or throws 404. Someone else's card is also a 404.
 * @param {any} userId
 * @param {string} id
 * @returns {Promise<object>} Card document.
 */
export async function getCard(userId, id) {
  // The card, or null if not found.
  const card = await Card.findOne({ _id: id, user: userId });
  if (!card) throw ApiError.notFound('Card not found');
  return card;
}

/**
 * Saves a new card. The user's first card becomes the default.
 * @param {any} userId
 * @param {object} data - Validated card fields.
 * @returns {Promise<object>} The new card.
 */
export async function createCard(userId, { isDefault, ...data }) {
  // Number of cards the user already has.
  const count = await Card.countDocuments({ user: userId });
  if (count >= MAX_SAVED_CARDS) throw ApiError.conflict(`You can save at most ${MAX_SAVED_CARDS} cards`);

  const card = new Card({ ...data, user: userId });
  await saveCard(card);
  if (isDefault || count === 0) await makeDefault(userId, card._id);
  return getCard(userId, card._id);
}

/**
 * Updates a card's name or expiry date, or makes it the default.
 * @param {any} userId
 * @param {string} id
 * @param {object} updates - Validated fields to change.
 * @returns {Promise<object>} The updated card.
 */
export async function updateCard(userId, id, { isDefault, ...updates }) {
  // Card to update (throws 404 if missing).
  const card = await getCard(userId, id);
  if (Object.keys(updates).length) {
    card.set(updates);
    await saveCard(card);
  }
  if (isDefault) await makeDefault(userId, card._id);
  return getCard(userId, id);
}

/**
 * Deletes a card. If it was the default, the newest remaining card takes over.
 * @param {any} userId
 * @param {string} id
 */
export async function deleteCard(userId, id) {
  // Card to delete (throws 404 if missing).
  const card = await getCard(userId, id);
  await card.deleteOne();
  if (!card.isDefault) return;
  // Newest remaining card, if any.
  const [next] = await listCards(userId);
  if (next) await makeDefault(userId, next._id);
}
