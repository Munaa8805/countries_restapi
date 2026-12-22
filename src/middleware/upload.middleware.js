import multer from 'multer';
import { config } from '../config/environment.js';
import { ALLOWED_IMAGE_MIME_TYPES } from '../constants/index.js';
import { ApiError } from '../utils/ApiError.js';

// Multer instance: keeps files in memory, enforces size/count limits and allowed MIME types.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.upload.maxFileSizeBytes, files: config.upload.maxFiles },
  /**
   * Accepts only files whose declared MIME type is an allowed image type.
   */
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
    return cb(ApiError.badRequest(`Unsupported file type. Allowed: ${ALLOWED_IMAGE_MIME_TYPES.join(', ')}`));
  },
});

/**
 * The declared mimetype comes from the client, so confirm the file's magic bytes too.
 * @param {Buffer} buffer - File contents.
 * @returns {string|null} Detected image MIME type, or null if not a supported image.
 */
function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/)) return 'image/gif';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/**
 * Rejects uploads whose contents are not a real image and overwrites each
 * file's mimetype with the detected one.
 */
function verifyFileContents(req, _res, next) {
  // Uploaded files, whether from upload.single() or upload.array().
  const files = req.file ? [req.file] : (req.files ?? []);
  for (const file of files) {
    // MIME type detected from the file's magic bytes.
    const detected = detectImageType(file.buffer);
    if (!detected || !ALLOWED_IMAGE_MIME_TYPES.includes(detected)) {
      return next(ApiError.badRequest(`File "${file.originalname}" is not a valid image`));
    }
    file.mimetype = detected;
  }
  return next();
}

/**
 * Fails the request with 400 when no file was uploaded.
 */
const requireFiles = (req, _res, next) => {
  // True when at least one file is present.
  const hasFiles = req.file || (Array.isArray(req.files) && req.files.length > 0);
  return hasFiles ? next() : next(ApiError.badRequest('No image file was uploaded'));
};

/**
 * Middleware chain for a single required image upload.
 * @param {string} [fieldName='image'] - Multipart form field name.
 * @returns {Function[]} Middleware to spread into a route.
 */
export const uploadSingleImage = (fieldName = 'image') => [upload.single(fieldName), requireFiles, verifyFileContents];

/**
 * Middleware chain for one or more required image uploads.
 * @param {string} [fieldName='images'] - Multipart form field name.
 * @param {number} [maxCount] - Maximum number of files.
 * @returns {Function[]} Middleware to spread into a route.
 */
export const uploadMultipleImages = (fieldName = 'images', maxCount = config.upload.maxFiles) => [
  upload.array(fieldName, maxCount),
  requireFiles,
  verifyFileContents,
];
