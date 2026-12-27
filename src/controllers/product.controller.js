import * as productService from '../services/product.service.js';
import * as reviewService from '../services/review.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** GET /products: paginated, filterable product list. */
export const listProducts = asyncHandler(async (req, res) => {
  const { items, pagination } = await productService.listProducts(req.validated.query);
  return ApiResponse.ok(res, items, 'Products retrieved successfully', pagination);
});

/** GET /products/:id: everything the product details screen shows. */
export const getProduct = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.validated.params.id);
  return ApiResponse.ok(res, product, 'Product retrieved successfully');
});

/** POST /products: creates a product. */
export const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body);
  return ApiResponse.created(res, product, 'Product created successfully');
});

/** PATCH /products/:id: updates only the provided fields. */
export const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.validated.params.id, req.body);
  return ApiResponse.ok(res, product, 'Product updated successfully');
});

/** DELETE /products/:id: deletes a product and its stored images. */
export const deleteProduct = asyncHandler(async (req, res) => {
  await productService.deleteProduct(req.validated.params.id);
  return ApiResponse.noContent(res);
});

/** POST /products/:id/images: adds gallery images. */
export const uploadImages = asyncHandler(async (req, res) => {
  const product = await productService.addImages(req.validated.params.id, req.files);
  return ApiResponse.created(res, product, 'Images uploaded successfully');
});

/** DELETE /products/:id/images/:imageId: removes one gallery image. */
export const deleteImage = asyncHandler(async (req, res) => {
  const { id, imageId } = req.validated.params;
  const product = await productService.deleteImage(id, imageId);
  return ApiResponse.ok(res, product, 'Image deleted successfully');
});

/** GET /products/:id/reviews: paginated reviews, newest first. */
export const listReviews = asyncHandler(async (req, res) => {
  const { items, pagination } = await reviewService.listReviews(req.validated.params.id, req.validated.query);
  return ApiResponse.ok(res, items, 'Reviews retrieved successfully', pagination);
});

/** POST /products/:id/reviews: adds the current user's review. */
export const createReview = asyncHandler(async (req, res) => {
  const review = await reviewService.createReview(req.validated.params.id, req.body, req.user._id);
  return ApiResponse.created(res, review, 'Review added successfully');
});

/** DELETE /products/:id/reviews/:reviewId: removes a review. */
export const deleteReview = asyncHandler(async (req, res) => {
  const { id, reviewId } = req.validated.params;
  await reviewService.deleteReview(id, reviewId, req.user);
  return ApiResponse.noContent(res);
});
