import { config } from '../../config/environment.js';
import { logger } from '../../utils/logger.js';
import { cloudinaryStorage } from './cloudinary.storage.js';
import { localStorage } from './local.storage.js';

// Active storage backend: Cloudinary when configured, otherwise the local disk.
const provider = config.cloudinary.enabled ? cloudinaryStorage : localStorage;

/** Name of the active provider ("cloudinary" or "local"). */
export const storageProviderName = provider.name;

/**
 * Uploads one image.
 * @param {Express.Multer.File} file
 * @param {string} folder - Destination folder.
 * @returns {Promise<{url: string, publicId: string}>}
 */
export async function uploadImage(file, folder) {
  return provider.upload(file, { folder });
}

/**
 * Uploads all files; if any fails, removes the ones that succeeded and rethrows.
 * @param {Express.Multer.File[]} files
 * @param {string} folder - Destination folder.
 * @returns {Promise<Array<{url: string, publicId: string}>>}
 */
export async function uploadImages(files, folder) {
  // Outcome of every upload, successful or not.
  const results = await Promise.allSettled(files.map((file) => provider.upload(file, { folder })));
  // Images that were stored successfully.
  const uploaded = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  // The first failed upload, if any.
  const failure = results.find((r) => r.status === 'rejected');
  if (failure) {
    await removeImages(uploaded);
    throw failure.reason;
  }
  return uploaded;
}

/**
 * Best-effort delete. A failed cleanup must not fail the request that triggered it,
 * so errors are logged rather than thrown.
 * @param {Array<{publicId?: string}|null|undefined>} images
 */
export async function removeImages(images) {
  // Only images that were stored by us (have a publicId).
  const targets = images.filter((image) => image?.publicId);
  await Promise.all(
    targets.map((image) =>
      provider.remove(image.publicId).catch((error) => logger.warn(`Failed to delete image ${image.publicId}: ${error.message}`)),
    ),
  );
}

/**
 * Best-effort delete of a single image.
 * @param {{publicId?: string}|null|undefined} image
 */
export const removeImage = (image) => removeImages([image]);
