import * as categoryService from '../services/category.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /categories: every category with its number of products. */
export const listCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listCategories();
  return ApiResponse.ok(res, categories, 'Categories retrieved successfully');
});

/** GET /categories/:id: one category. */
export const getCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategory(req.validated.params.id);
  return ApiResponse.ok(res, category, 'Category retrieved successfully');
});

/** POST /categories: creates a category. */
export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  return ApiResponse.created(res, category, 'Category created successfully');
});

/** PATCH /categories/:id: updates a category and, when renamed, its products. */
export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.validated.params.id, req.body);
  return ApiResponse.ok(res, category, 'Category updated successfully');
});

/** DELETE /categories/:id: deletes an empty category. */
export const deleteCategory = asyncHandler(async (req, res) => {
  await categoryService.deleteCategory(req.validated.params.id);
  return ApiResponse.noContent(res);
});
