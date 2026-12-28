import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { Category } from '../../src/models/category.model.js';
import { Product } from '../../src/models/product.model.js';
import { logger } from '../../src/utils/logger.js';

/**
 * Adds the categories from data/categories.json, plus any other name that
 * products already use. Existing categories are not changed. Then saves the right
 * category id on every product, matched by category name.
 */
export async function addCategories() {
  await Category.createIndexes();
  // Categories from the data file.
  const categories = JSON.parse(await fs.readFile(new URL('../../data/categories.json', import.meta.url), 'utf8'));
  const inUse = (await Product.distinct('category')).map((name) => ({ name }));
  // Lowercase names that exist so far, because names are unique ignoring case.
  const existing = new Set((await Category.distinct('name')).map((name) => name.toLowerCase()));
  // Number of categories added by this run.
  let added = 0;
  for (const category of [...categories, ...inUse]) {
    if (existing.has(category.name.toLowerCase())) continue;
    // Same id under another name: the category was renamed through the API.
    if (category._id && (await Category.exists({ _id: category._id }))) continue;
    await Category.create(category);
    existing.add(category.name.toLowerCase());
    added += 1;
  }
  logger.info(`Categories: ${added} added, ${existing.size - added} already existed`);

  // Number of products whose category id was missing or wrong.
  let linked = 0;
  for (const { _id, name } of await Category.find()) {
    const result = await Product.updateMany({ category: name, categoryId: mongoose.trusted({ $ne: _id }) }, { categoryId: _id });
    linked += result.modifiedCount;
  }
  logger.info(`Products given a category id: ${linked}`);
}
