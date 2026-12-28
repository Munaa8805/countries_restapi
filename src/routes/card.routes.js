import { Router } from 'express';
import * as cardController from '../controllers/card.controller.js';
import { authMiddleware } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as schemas from '../validators/card.validator.js';

// Router mounted at /cards; every route acts on the signed-in user's own cards.
const router = Router();
router.use(authMiddleware);

router.route('/').get(cardController.listCards).post(validateRequest(schemas.createCardSchema), cardController.createCard);

router
  .route('/:id')
  .get(validateRequest(schemas.cardIdSchema), cardController.getCard)
  .patch(validateRequest(schemas.updateCardSchema), cardController.updateCard)
  .delete(validateRequest(schemas.cardIdSchema), cardController.deleteCard);

export default router;
