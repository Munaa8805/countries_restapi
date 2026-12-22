import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../../config/environment.js';

// File extension to use for each accepted image MIME type.
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

/**
 * Absolute path of the upload directory.
 * @returns {string}
 */
const root = () => path.resolve(config.upload.dir);

/**
 * Resolves a stored publicId to an absolute path, refusing anything outside the upload dir.
 * @param {string} publicId - Relative path inside the upload dir.
 * @returns {string} Absolute file path.
 */
function resolveSafe(publicId) {
  // Candidate absolute path.
  const absolute = path.resolve(root(), publicId);
  if (!absolute.startsWith(root() + path.sep)) throw new Error('Invalid file path');
  return absolute;
}

/** Development fallback used when Cloudinary credentials are not configured. */
export const localStorage = {
  // Provider identifier.
  name: 'local',

  /**
   * Writes the file under UPLOAD_DIR with a random name.
   * @param {{buffer: Buffer, mimetype: string}} file - Multer file.
   * @param {{folder: string}} options - Sub-folder inside the upload dir.
   * @returns {Promise<{url: string, publicId: string}>}
   */
  async upload(file, { folder }) {
    // Relative path used as the image's id, e.g. "avatars/<id>/<uuid>.png".
    const publicId = path.posix.join(folder, `${crypto.randomUUID()}.${EXTENSIONS[file.mimetype] ?? 'bin'}`);
    // Absolute path to write the file to.
    const destination = resolveSafe(publicId);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, file.buffer);
    return { url: `${config.publicUrl}/uploads/${publicId}`, publicId };
  },

  /**
   * Deletes the file (ignores files that are already gone).
   * @param {string} publicId - Relative path inside the upload dir.
   */
  async remove(publicId) {
    await fs.rm(resolveSafe(publicId), { force: true });
  },
};
