import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import * as countryController from '../controllers/country.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { uploadMultipleImages, uploadSingleImage } from '../middleware/upload.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/country.validator.js';

// Router mounted at /countries.
const router = Router();
// Middleware chain: logged in as an admin or manager.
const editors = [authMiddleware, authorizeRoles(ROLES.ADMIN, ROLES.MANAGER)];
// Middleware chain: logged in as an admin.
const admins = [authMiddleware, authorizeRoles(ROLES.ADMIN)];

// Public reads
router.get('/', validateRequest(schemas.listCountriesSchema), countryController.listCountries);
router.get('/code/:code', validateRequest(schemas.countryCodeSchema), countryController.getCountryByCode);
router.get('/:id', validateRequest(schemas.countryIdSchema), countryController.getCountry);

// Writes: admins and managers; deletion: admins only
router.post('/', ...editors, validateRequest(schemas.createCountrySchema), countryController.createCountry);
router.put('/:id', ...editors, validateRequest(schemas.replaceCountrySchema), countryController.replaceCountry);
router.patch('/:id', ...editors, validateRequest(schemas.updateCountrySchema), countryController.updateCountry);
router.delete('/:id', ...admins, validateRequest(schemas.countryIdSchema), countryController.deleteCountry);

// Images
router.put(
  '/:id/flag',
  ...editors,
  validateRequest(schemas.countryIdSchema),
  ...uploadSingleImage('flag'),
  countryController.uploadFlag,
);
router.post(
  '/:id/images',
  ...editors,
  validateRequest(schemas.countryIdSchema),
  ...uploadMultipleImages('images'),
  countryController.uploadImages,
);
router.delete('/:id/images/:imageId', ...editors, validateRequest(schemas.countryImageSchema), countryController.deleteImage);

export default router;
