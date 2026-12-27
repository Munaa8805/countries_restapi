import { z } from 'zod';
import { ROLE_VALUES } from '../constants/index.js';
import {
  address,
  booleanQuery,
  email,
  idParamSchema,
  nonEmpty,
  paginationQuery,
  password,
  personName,
  phone,
} from './common.validator.js';

/** GET /users: pagination plus role and active-status filters. */
export const listUsersSchema = {
  query: z.object({
    ...paginationQuery,
    role: z.enum(ROLE_VALUES).optional(),
    isActive: booleanQuery.optional(),
  }),
};

/** Routes with a user `:id` param. */
export const userIdSchema = { params: idParamSchema };

/** POST /users (admin): create an account with an optional role and status. */
export const createUserSchema = {
  body: z.object({
    name: personName,
    email,
    password,
    phone: phone.nullable().optional(),
    address: address.nullable().optional(),
    role: z.enum(ROLE_VALUES).optional(),
    isActive: z.boolean().optional(),
    isEmailVerified: z.boolean().optional(),
  }),
};

/** PATCH /users/:id (admin): update any subset of account fields (at least one). A new address replaces the old one; null removes a phone or address. */
export const updateUserSchema = {
  params: idParamSchema,
  body: nonEmpty(
    z.object({
      name: personName.optional(),
      email: email.optional(),
      phone: phone.nullable().optional(),
      address: address.nullable().optional(),
      role: z.enum(ROLE_VALUES).optional(),
      isActive: z.boolean().optional(),
      isEmailVerified: z.boolean().optional(),
    }),
  ),
};
