import mongoose from 'mongoose';
import { Cart } from '../models/cart.model.js';
import { Favorite } from '../models/favorite.model.js';
import { Product } from '../models/product.model.js';
import { Review } from '../models/review.model.js';
import { ApiError } from '../utils/ApiError.js';
import { containsRegex, paginate, parseFields, parseSort } from '../utils/query.js';
import { SELECTABLE_PRODUCT_FIELDS, SORTABLE_PRODUCT_FIELDS } from '../validators/product.validator.js';
import { resolveCategory } from './category.service.js';
import { removeImage, removeImages, uploadImages } from './storage/index.js';

/** Maximum number of gallery images per product. */
export const MAX_PRODUCT_IMAGES = 10;

/**
 * Turns validated list query params into a MongoDB filter. Operators are marked
 * trusted because the global sanitizeFilter would otherwise neutralise them.
 * @param {object} query - Validated query from listProductsSchema.
 * @returns {object} Mongo filter.
 */
function buildFilter(query) {
  // Filter accumulated from the provided query params.
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.brand) filter.brand = containsRegex(query.brand);
  if (query.ratingMin !== undefined) filter.ratingAverage = mongoose.trusted({ $gte: query.ratingMin });
  if (query.inStock !== undefined) filter.stock = query.inStock ? mongoose.trusted({ $gt: 0 }) : 0;
  // compareAtPrice is always higher than price, so having one means being on sale.
  if (query.onSale !== undefined) filter.compareAtPrice = query.onSale ? mongoose.trusted({ $ne: null }) : null;

  if (query.priceMin !== undefined || query.priceMax !== undefined) {
    filter.price = mongoose.trusted({
      ...(query.priceMin !== undefined && { $gte: query.priceMin }),
      ...(query.priceMax !== undefined && { $lte: query.priceMax }),
    });
  }

  if (query.search) {
    // Case-insensitive "contains" pattern for the search text.
    const pattern = containsRegex(query.search);
    filter.$or = [{ name: pattern }, { brand: pattern }, { description: pattern }, { sku: query.search.toUpperCase() }];
  }
  return filter;
}

/**
 * Lists products with filtering, sorting, field selection and pagination.
 * `sameCategoryAs` lists the other products in that product's category (404 if it does not exist).
 * @param {object} query - Validated query params.
 * @returns {Promise<{items: object[], pagination: object}>}
 */
export async function listProducts(query) {
  const filter = buildFilter(query);
  if (query.sameCategoryAs) {
    // The product being viewed, left out of its own results.
    const product = await getProductById(query.sameCategoryAs);
    filter.category = product.category;
    filter._id = mongoose.trusted({ $ne: product._id });
  }
  return paginate(Product, filter, {
    page: query.page,
    limit: query.limit,
    sort: parseSort(query.sort, SORTABLE_PRODUCT_FIELDS, { createdAt: -1, _id: 1 }),
    select: parseFields(query.fields, SELECTABLE_PRODUCT_FIELDS),
  });
}

/**
 * Loads a product by id or throws 404.
 * @param {string} id
 * @returns {Promise<object>} Product document.
 */
export async function getProductById(id) {
  // The product, or null if not found.
  const product = await Product.findById(id);
  if (!product) throw ApiError.notFound('Product not found');
  return product;
}

/**
 * Creates a product. A duplicate sku is rejected with 409 by the unique index.
 * @param {object} data - Validated product fields.
 * @returns {Promise<object>} The new product.
 */
export async function createProduct(data) {
  return Product.create({ ...data, ...(await resolveCategory(data)) });
}

/**
 * Updates only the provided fields.
 * @param {string} id
 * @param {object} data - Fields to change.
 * @returns {Promise<object>} The saved product.
 */
export async function updateProduct(id, data) {
  // Existing product (throws 404 if missing).
  const product = await getProductById(id);
  product.set(data);
  if (data.category || data.categoryId) product.set(await resolveCategory(data));
  await product.save();
  return product;
}

/**
 * Deletes a product with its reviews, favorites, cart lines and stored images.
 * Orders keep their own copy of the product details.
 * @param {string} id
 */
export async function deleteProduct(id) {
  // Product to delete (throws 404 if missing).
  const product = await getProductById(id);
  await product.deleteOne();
  await Promise.all([
    Review.deleteMany({ product: product._id }),
    Favorite.deleteMany({ product: product._id }),
    // A leftover cart line would block that customer's checkout.
    Cart.updateMany(
      { 'items.product': product._id },
      { $pull: { items: { product: product._id } }, $inc: { __v: 1 } },
    ),
  ]);
  await removeImages(product.images);
}

/**
 * Adds gallery images, enforcing MAX_PRODUCT_IMAGES. Uploaded files are removed
 * again if the save fails.
 * @param {string} id
 * @param {Express.Multer.File[]} files
 * @returns {Promise<object>} The saved product.
 */
export async function addImages(id, files) {
  // Product to update (throws 404 if missing).
  const product = await getProductById(id);
  if (product.images.length + files.length > MAX_PRODUCT_IMAGES) {
    throw ApiError.badRequest(
      `A product can have at most ${MAX_PRODUCT_IMAGES} images (currently ${product.images.length})`,
    );
  }

  // Newly stored images [{ url, publicId }].
  const uploaded = await uploadImages(files, `products/${product._id}`);
  try {
    product.images.push(...uploaded);
    await product.save();
  } catch (error) {
    await removeImages(uploaded);
    throw error;
  }
  return product;
}

/**
 * Removes one gallery image from the product and from storage.
 * @param {string} id - Product id.
 * @param {string} imageId - Gallery image sub-document id.
 * @returns {Promise<object>} The saved product.
 */
export async function deleteImage(id, imageId) {
  // Product to update (throws 404 if missing).
  const product = await getProductById(id);
  // The gallery image sub-document, or null.
  const image = product.images.id(imageId);
  if (!image) throw ApiError.notFound('Image not found');

  // Copy of the image's storage details, kept for deletion after the save.
  const removed = { url: image.url, publicId: image.publicId };
  image.deleteOne();
  await product.save();
  await removeImage(removed);
  return product;
}
