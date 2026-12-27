// Building blocks shared by the OpenAPI spec files.

export const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
export const json = (schema, example) => ({ 'application/json': { schema, ...(example && { example }) } });

/** Wraps a data schema in the standard success envelope. */
export const success = (description, dataSchema = { nullable: true }, { paginated = false } = {}) => ({
  description,
  content: json({
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      message: { type: 'string' },
      data: dataSchema,
      pagination: paginated ? ref('Pagination') : { nullable: true, example: null },
    },
  }),
});

export const errorResponse = (name) => ({ $ref: `#/components/responses/${name}` });
export const secured = [{ bearerAuth: [] }];
export const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', example: '6650f1c2a1b2c3d4e5f60718' } };
export const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
  { name: 'search', in: 'query', schema: { type: 'string' } },
];
