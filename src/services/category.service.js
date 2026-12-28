import { Category } from '../models/category.model.js';
import { Product } from '../models/product.model.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Loads a category by id or throws 404.
 * @param {string} id
 * @returns {Promise<object>} Category document.
 */
async function findCategory(id) {
  // The category, or null if not found.
  const category = await Category.findById(id);
  if (!category) throw ApiError.notFound('Category not found');
  return category;
}

/**
 * Adds the number of products to a category.
 * @param {object} category - Category document.
 * @returns {Promise<object>}
 */
const withProductCount = async (category) => ({
  ...category.toJSON(),
  productCount: await Product.countDocuments({ category: category.name }),
});

/**
 * Lists every category by name, each with its number of products.
 * @returns {Promise<object[]>}
 */
export async function listCategories() {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ name: 1 }),
    Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);
  // Category name -> number of products.
  const countByName = new Map(counts.map(({ _id, count }) => [_id, count]));
  return categories.map((category) => ({ ...category.toJSON(), productCount: countByName.get(category.name) ?? 0 }));
}

/**
 * Loads one category with its number of products, or throws 404.
 * @param {string} id
 * @returns {Promise<object>}
 */
export async function getCategory(id) {
  return withProductCount(await findCategory(id));
}

/**
 * Creates a category. A name already in use is rejected with 409 by the unique index.
 * @param {{name: string, description?: string}} data
 * @returns {Promise<object>}
 */
export async function createCategory(data) {
  return withProductCount(await Category.create(data));
}

/**
 * Updates a category. Renaming it also moves its products to the new name.
 * @param {string} id
 * @param {{name?: string, description?: string}} data
 * @returns {Promise<object>}
 */
export async function updateCategory(id, data) {
  // Existing category (throws 404 if missing).
  const category = await findCategory(id);
  // Name its products use until now.
  const oldName = category.name;
  category.set(data);
  await category.save();
  if (category.name !== oldName) await Product.updateMany({ category: oldName }, { category: category.name });
  return withProductCount(category);
}

/**
 * Deletes a category that has no products.
 * @param {string} id
 */
export async function deleteCategory(id) {
  // Category to delete (throws 404 if missing).
  const category = await findCategory(id);
  const count = await Product.countDocuments({ category: category.name });
  if (count) throw ApiError.conflict(`${category.name} still has ${count} product(s). Move or delete them first`);
  await category.deleteOne();
}

/**
 * Finds the category a product is being put in and returns both of its product
 * fields. Throws 422 when it does not exist or the name and id do not match.
 * @param {{category?: string, categoryId?: string}} data - At least one of the two.
 * @returns {Promise<{category: string, categoryId: any}>}
 */
export async function resolveCategory({ category: name, categoryId }) {
  // The matching category, or null.
  const category = await Category.findOne({ ...(name && { name }), ...(categoryId && { _id: categoryId }) });
  if (category) return { category: category.name, categoryId: category._id };
  const message = name && categoryId ? 'category and categoryId do not match' : 'Category does not exist. See GET /categories';
  throw ApiError.validation([{ field: name ? 'body.category' : 'body.categoryId', message }]);
}
