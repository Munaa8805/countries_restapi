import { z } from 'zod';
import { CARD_BRANDS } from '../constants/index.js';
import { idParamSchema, nonEmpty } from './common.validator.js';

// Digits are refused so a card number cannot end up in the name.
const cardholderName = z.string().trim().min(2).max(80).regex(/^\D+$/, 'Cardholder name cannot contain digits');
const expMonth = z.number().int().min(1).max(12);
const expYear = z.number().int().min(2000).max(2100);
// A card stops being the default only when another one takes over.
const isDefault = z.literal(true, 'isDefault can only be true; make another card the default instead');

/** Refuses unknown fields instead of ignoring them, so a client sending a card number or CVV finds out. */
const cardBody = (shape) =>
  z.strictObject(shape, {
    error: (issue) =>
      issue.code === 'unrecognized_keys'
        ? `Unknown field: ${issue.keys.join(', ')}. Never send the full card number or CVV`
        : undefined,
  });

/** Routes with a card `:id` param. */
export const cardIdSchema = { params: idParamSchema };

/** POST /cards. */
export const createCardSchema = {
  body: cardBody({
    cardholderName,
    brand: z.enum(CARD_BRANDS),
    last4: z.string().regex(/^\d{4}$/, 'last4 must be exactly 4 digits'),
    expMonth,
    expYear,
    isDefault: isDefault.optional(),
  }),
};

/** PATCH /cards/:id (at least one field). A different card number means a different card, so brand and last4 are fixed. */
export const updateCardSchema = {
  params: idParamSchema,
  body: nonEmpty(
    cardBody({
      cardholderName: cardholderName.optional(),
      expMonth: expMonth.optional(),
      expYear: expYear.optional(),
      isDefault: isDefault.optional(),
    }),
  ),
};
