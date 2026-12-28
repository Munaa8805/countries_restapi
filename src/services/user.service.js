import { Card } from '../models/card.model.js';
import { Cart } from '../models/cart.model.js';
import { Favorite } from '../models/favorite.model.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/ApiError.js';
import { containsRegex, paginate, parseSort } from '../utils/query.js';
import { removeImage } from './storage/index.js';
import { revokeAllUserTokens } from './token.service.js';

// Fields clients may sort the user list by.
const SORTABLE_FIELDS = ['name', 'email', 'role', 'createdAt', 'lastLoginAt'];

/**
 * Lists users with optional role/status filters and name/email search.
 * @param {{page: number, limit: number, sort?: string, search?: string, role?: string, isActive?: boolean}} query
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listUsers({ page, limit, sort, search, role, isActive }) {
  // Mongo filter built from the provided params.
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;
  if (search) filter.$or = [{ name: containsRegex(search) }, { email: containsRegex(search) }];

  return paginate(User, filter, { page, limit, sort: parseSort(sort, SORTABLE_FIELDS) });
}

/**
 * Loads a user by id or throws 404.
 * @param {string} id
 * @returns {Promise<object>} User document.
 */
export async function getUserById(id) {
  // The user, or null if not found.
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  return user;
}

/**
 * Creates a user (admin), rejecting duplicate emails.
 * @param {object} data - Validated user fields.
 * @returns {Promise<object>} The new user.
 */
export async function createUser(data) {
  if (await User.exists({ email: data.email })) {
    throw ApiError.conflict('Email is already registered', [{ field: 'email', message: 'Email is already registered' }]);
  }
  return User.create(data);
}

/**
 * Updates a user (admin). Admins cannot change their own role or deactivate themselves.
 * Role changes and deactivation sign the user out everywhere.
 * @param {string} id - Id of the user to update.
 * @param {object} updates - Validated fields to change.
 * @param {object} actor - The admin performing the update.
 * @returns {Promise<object>} The saved user.
 */
export async function updateUser(id, updates, actor) {
  // True when the admin is editing their own account.
  const isSelf = String(actor._id) === String(id);
  if (isSelf && (updates.role !== undefined || updates.isActive === false)) {
    throw ApiError.forbidden('You cannot change your own role or deactivate your own account');
  }

  // User to update (throws 404 if missing).
  const user = await getUserById(id);
  if (updates.email && updates.email !== user.email && (await User.exists({ email: updates.email }))) {
    throw ApiError.conflict('Email is already registered', [{ field: 'email', message: 'Email is already registered' }]);
  }

  user.set(updates);
  await user.save();

  // Deactivated users or role changes should not keep existing sessions.
  if (updates.isActive === false || updates.role !== undefined) await revokeAllUserTokens(user._id);
  return user;
}

/**
 * Deletes a user, their sessions, cart, favorites, saved cards and avatar. Orders and reviews are kept.
 * Admins cannot delete themselves.
 * @param {string} id - Id of the user to delete.
 * @param {object} actor - The admin performing the deletion.
 */
export async function deleteUser(id, actor) {
  if (String(actor._id) === String(id)) throw ApiError.forbidden('You cannot delete your own account');

  // User to delete (throws 404 if missing).
  const user = await getUserById(id);
  await user.deleteOne();
  await revokeAllUserTokens(user._id);
  await Promise.all([
    Cart.deleteOne({ user: user._id }),
    Favorite.deleteMany({ user: user._id }),
    Card.deleteMany({ user: user._id }),
  ]);
  if (user.avatar) await removeImage(user.avatar);
}
