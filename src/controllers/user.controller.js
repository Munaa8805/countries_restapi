import * as userService from '../services/user.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /users: paginated, filterable user list. */
export const listUsers = asyncHandler(async (req, res) => {
  const { items, pagination } = await userService.listUsers(req.validated.query);
  return ApiResponse.ok(res, items, 'Users retrieved successfully', pagination);
});

/** GET /users/:id: one user. */
export const getUser = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.validated.params.id);
  return ApiResponse.ok(res, user, 'User retrieved successfully');
});

/** POST /users: creates a user (admin only). */
export const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);
  return ApiResponse.created(res, user, 'User created successfully');
});

/** PATCH /users/:id: updates a user (admin only). */
export const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.validated.params.id, req.body, req.user);
  return ApiResponse.ok(res, user, 'User updated successfully');
});

/** DELETE /users/:id: deletes a user (admin only). */
export const deleteUser = asyncHandler(async (req, res) => {
  await userService.deleteUser(req.validated.params.id, req.user);
  return ApiResponse.noContent(res);
});
