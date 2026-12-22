/**
 * Seeds an admin user and imports countries from data/countries.json.
 * Safe to re-run: users are matched by email and countries by ISO code (upsert).
 *
 * Usage:
 *   npm run seed                       # upsert admin + countries
 *   npm run seed -- --reset            # delete all countries first, then import
 *   npm run seed -- --file other.json  # import from another file
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { ROLES } from '../src/constants/index.js';
import { Country } from '../src/models/country.model.js';
import { User } from '../src/models/user.model.js';
import { logger } from '../src/utils/logger.js';
import { normalizeCountries } from './lib/normalizeCountries.js';

// Parsed command-line flags: --reset and --file <path>.
const { values: args } = parseArgs({
  options: {
    reset: { type: 'boolean', default: false },
    file: { type: 'string', default: 'data/countries.json' },
  },
});

// Admin account to create, overridable through SEED_ADMIN_* environment variables.
const ADMIN = {
  name: process.env.SEED_ADMIN_NAME ?? 'Administrator',
  email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
  password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin12345',
};

/**
 * Reads the source JSON file; accepts a bare array or { "data": [...] }.
 * @param {string} file - Path to the JSON file.
 * @returns {Promise<object[]>} Raw country records.
 */
async function readCountryFile(file) {
  // Parsed file contents.
  const json = JSON.parse(await fs.readFile(path.resolve(file), 'utf8'));
  // The array of country records.
  const records = Array.isArray(json) ? json : json.data;
  if (!Array.isArray(records)) throw new Error(`${file} must be an array or { "data": [...] }`);
  return records;
}

/**
 * Creates the admin user unless one with the same email already exists.
 * @returns {Promise<object>} The admin user document.
 */
async function seedAdmin() {
  // Admin from a previous run, if any.
  const existing = await User.findOne({ email: ADMIN.email });
  if (existing) {
    logger.info(`Admin ${ADMIN.email} already exists`);
    return existing;
  }
  // Newly created admin.
  const admin = await User.create({ ...ADMIN, role: ROLES.ADMIN, isEmailVerified: true });
  logger.info(`Created admin ${ADMIN.email}`);
  return admin;
}

/**
 * Normalizes, validates and upserts every country from the source file.
 * @param {object} admin - User recorded as createdBy / updatedBy.
 */
async function seedCountries(admin) {
  // Raw records from the source file.
  const records = await readCountryFile(args.file);
  // Model-ready documents, plus log lines for merged and skipped records.
  const { countries, merged, skipped } = normalizeCountries(records);

  merged.forEach((line) => logger.info(`Merged duplicate: ${line}`));
  skipped.forEach((line) => logger.warn(`Skipped: ${line}`));

  // Validate everything before writing, so a bad record never leaves a half-imported dataset.
  const results = await Promise.all(
    countries.map((doc) =>
      new Country(doc).validate().then(
        () => null,
        (error) => ({ doc, error }),
      ),
    ),
  );
  // Records that failed validation, with their errors.
  const invalid = results.filter(Boolean);
  if (invalid.length) {
    for (const { doc, error } of invalid) {
      logger.error(`${doc.name} (${doc.code}): ${Object.values(error.errors).map((e) => e.message).join('; ')}`);
    }
    throw new Error(`${invalid.length} countries failed validation; nothing was imported`);
  }

  if (args.reset) {
    // Number of countries removed by --reset.
    const { deletedCount } = await Country.deleteMany({});
    logger.info(`--reset: deleted ${deletedCount} existing countries`);
  }

  // One upsert per country, matched by ISO alpha-2 code.
  const operations = countries.map(({ _id, ...fields }) => ({
    updateOne: {
      filter: { code: fields.code },
      update: {
        $set: { ...fields, updatedBy: admin._id },
        // Keep the source ids for new documents so references from other systems stay valid.
        $setOnInsert: { _id, createdBy: admin._id },
      },
      upsert: true,
    },
  }));

  // Bulk write summary (inserted / modified counts).
  const result = await Country.bulkWrite(operations, { ordered: false });
  logger.info(
    `Countries: ${result.upsertedCount} inserted, ${result.modifiedCount} updated, ` +
      `${countries.length - result.upsertedCount - result.modifiedCount} unchanged (${countries.length} in file)`,
  );
}

/**
 * Runs the whole seed: connect, sync indexes, seed admin, then countries.
 */
async function seed() {
  await connectDatabase();
  await Country.syncIndexes();
  // Admin user used as the author of imported countries.
  const admin = await seedAdmin();
  await seedCountries(admin);
}

seed()
  .catch((error) => {
    logger.error(error.message);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
