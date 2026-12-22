import { cloudinary } from '../../config/cloudinary.js';
import { config } from '../../config/environment.js';

/** Storage provider that keeps images on Cloudinary. */
export const cloudinaryStorage = {
  // Provider identifier.
  name: 'cloudinary',

  /**
   * Streams an in-memory file to Cloudinary.
   * @param {{buffer: Buffer}} file - Multer file.
   * @param {{folder: string}} options - Sub-folder under CLOUDINARY_FOLDER.
   * @returns {Promise<{url: string, publicId: string}>}
   */
  upload(file, { folder }) {
    return new Promise((resolve, reject) => {
      // Cloudinary upload stream; the callback settles the promise.
      const stream = cloudinary.uploader.upload_stream(
        { folder: `${config.cloudinary.folder}/${folder}`, resource_type: 'image' },
        (error, result) => (error ? reject(error) : resolve({ url: result.secure_url, publicId: result.public_id })),
      );
      stream.end(file.buffer);
    });
  },

  /**
   * Deletes an image from Cloudinary.
   * @param {string} publicId - Cloudinary public id.
   */
  async remove(publicId) {
    await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  },
};
