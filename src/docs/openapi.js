import { config } from '../config/environment.js';
import { CONTINENTS, REGIONS, ROLE_VALUES } from '../constants/index.js';
import { errorResponse, idParam, json, pageParams, ref, secured, success } from './helpers.js';
import { storePaths, storeSchemas, storeTags } from './store.openapi.js';

const authData = {
  type: 'object',
  properties: {
    user: ref('User'),
    accessToken: { type: 'string' },
    refreshToken: { type: 'string', description: 'Also set as an httpOnly cookie for browser clients' },
    accessTokenExpiresIn: { type: 'string', example: '15m' },
  },
};

const countryExample = {
  name: 'Mongolia',
  officialName: 'Mongolia',
  code: 'MN',
  code3: 'MNG',
  capital: 'Ulaanbaatar',
  region: 'Asia',
  subregion: 'Eastern Asia',
  population: 3398366,
  area: 1564110,
  languages: ['Mongolian'],
  currencies: [{ code: 'MNT', name: 'Mongolian tögrög', symbol: '₮' }],
  callingCode: '+976',
  timezones: ['UTC+07:00', 'UTC+08:00'],
  continents: ['Asia'],
  borders: ['CHN', 'RUS'],
  nativeNames: [{ language: 'mon', official: 'Монгол улс', common: 'Монгол улс' }],
  yearlyData: { 2024: 23586, 2025: 25804 },
  touristDestinations: [
    { name: 'Gobi Desert', description: 'A vast region of dunes, dramatic cliffs and fossil sites, offering camel journeys and nomadic cultural experiences.' },
  ],
  isIndependent: true,
};

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Country REST API',
    version: '1.0.0',
    description:
      'REST API for country data and an electronics store, with JWT authentication (access + rotating refresh tokens), role-based access control (admin, manager, user) and image uploads.\n\n' +
      'All responses use the envelope `{ success, message, data, pagination }` on success and `{ success, message, errors }` on failure.',
  },
  servers: [{ url: `${config.publicUrl}${config.apiPrefix}` }],
  tags: [
    { name: 'Auth', description: 'Registration, login, tokens and the current user profile' },
    { name: 'Users', description: 'User management (admin; managers can read)' },
    { name: 'Countries', description: 'Country CRUD, search, filtering and images' },
    ...storeTags,
    { name: 'System' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      ...storeSchemas,
      Image: {
        type: 'object',
        properties: { _id: { type: 'string' }, url: { type: 'string', format: 'uri' }, publicId: { type: 'string' } },
      },
      Address: {
        type: 'object',
        required: ['streetAddress', 'city', 'country'],
        properties: {
          streetAddress: { type: 'string', minLength: 3, maxLength: 200, example: '1 Main Street' },
          aptSuite: { type: 'string', maxLength: 50, example: 'Apt 4B' },
          city: { type: 'string', maxLength: 100, example: 'Springfield' },
          state: { type: 'string', maxLength: 100, example: 'IL' },
          zipCode: { type: 'string', maxLength: 20, example: '62701' },
          country: { type: 'string', pattern: '^[A-Z]{2}$', description: 'ISO 3166-1 alpha-2', example: 'US' },
        },
      },
      User: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          name: { type: 'string', example: 'Jane Doe' },
          email: { type: 'string', format: 'email', example: 'jane@example.com' },
          role: { type: 'string', enum: ROLE_VALUES },
          avatar: { allOf: [ref('Image')], nullable: true },
          phone: { type: 'string', nullable: true, example: '+1 555 010 0199' },
          address: { allOf: [ref('Address')], nullable: true },
          isActive: { type: 'boolean' },
          isEmailVerified: { type: 'boolean' },
          lastLoginAt: { type: 'string', format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Currency: {
        type: 'object',
        required: ['code', 'name'],
        properties: { code: { type: 'string', example: 'MNT' }, name: { type: 'string' }, symbol: { type: 'string' } },
      },
      CountryInput: {
        type: 'object',
        required: ['name', 'code', 'region'],
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 100 },
          officialName: { type: 'string' },
          code: { type: 'string', pattern: '^[A-Z]{2}$', description: 'ISO 3166-1 alpha-2' },
          code3: { type: 'string', pattern: '^[A-Z]{3}$', description: 'ISO 3166-1 alpha-3' },
          capital: { type: 'string' },
          region: { type: 'string', enum: REGIONS },
          continents: { type: 'array', items: { type: 'string', enum: CONTINENTS } },
          subregion: { type: 'string' },
          population: { type: 'integer', minimum: 0 },
          area: { type: 'number', minimum: 0, description: 'km²' },
          languages: { type: 'array', items: { type: 'string' } },
          currencies: { type: 'array', items: ref('Currency') },
          callingCode: { type: 'string', example: '+976' },
          timezones: { type: 'array', items: { type: 'string' } },
          borders: { type: 'array', items: { type: 'string', example: 'CHN' }, description: 'ISO alpha-3 codes of neighbouring countries' },
          nativeNames: {
            type: 'array',
            items: {
              type: 'object',
              properties: { language: { type: 'string', example: 'mon' }, official: { type: 'string' }, common: { type: 'string' } },
            },
          },
          yearlyData: {
            type: 'object',
            additionalProperties: { type: 'number' },
            description: 'Numeric value per year (keys are 4-digit years)',
            example: { 2024: 23586, 2025: 25804 },
          },
          touristDestinations: {
            type: 'array',
            maxItems: 50,
            description: 'Notable places to visit',
            items: {
              type: 'object',
              required: ['name'],
              properties: { name: { type: 'string', maxLength: 150, example: 'Gobi Desert' }, description: { type: 'string', maxLength: 1000 } },
            },
          },
          isIndependent: { type: 'boolean' },
        },
        example: countryExample,
      },
      Country: {
        allOf: [
          ref('CountryInput'),
          {
            type: 'object',
            properties: {
              _id: { type: 'string' },
              flag: {
                type: 'object',
                nullable: true,
                description: 'External flag (png url + svg) or an uploaded image (has publicId)',
                properties: { url: { type: 'string' }, svg: { type: 'string' }, alt: { type: 'string' }, publicId: { type: 'string' } },
              },
              images: { type: 'array', items: ref('Image') },
              createdBy: { oneOf: [{ type: 'string' }, ref('User')] },
              updatedBy: { oneOf: [{ type: 'string' }, ref('User')] },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
          },
        ],
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          total: { type: 'integer', example: 250 },
          totalPages: { type: 'integer', example: 13 },
          hasNextPage: { type: 'boolean', example: true },
          hasPrevPage: { type: 'boolean', example: false },
        },
      },
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          errors: {
            type: 'array',
            items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } },
          },
        },
      },
    },
    responses: {
      BadRequest: { description: 'Bad request', content: json(ref('Error')) },
      Unauthorized: {
        description: 'Missing, invalid or expired token',
        content: json(ref('Error'), { success: false, message: 'Token has expired', errors: [] }),
      },
      Forbidden: {
        description: 'Authenticated but not allowed',
        content: json(ref('Error'), { success: false, message: 'You do not have permission to perform this action', errors: [] }),
      },
      NotFound: { description: 'Resource not found', content: json(ref('Error')) },
      Conflict: { description: 'Duplicate resource', content: json(ref('Error')) },
      ValidationError: {
        description: 'Validation failed',
        content: json(ref('Error'), {
          success: false,
          message: 'Validation failed',
          errors: [{ field: 'body.email', message: 'Email is invalid' }],
        }),
      },
      TooManyRequests: { description: 'Rate limit exceeded', content: json(ref('Error')) },
      PayloadTooLarge: { description: 'File or body too large', content: json(ref('Error')) },
    },
  },
  paths: {
    ...storePaths,
    '/health': {
      get: { tags: ['System'], summary: 'Health check', responses: { 200: success('Service healthy'), 503: { description: 'Database unavailable' } } },
    },

    // ---------------- Auth ----------------
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user',
        requestBody: {
          required: true,
          content: json(
            {
              type: 'object',
              required: ['name', 'email', 'password'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                password: { type: 'string', minLength: 8, description: 'At least 8 characters with a letter and a number' },
              },
            },
            { name: 'Jane Doe', email: 'jane@example.com', password: 'Secret123' },
          ),
        },
        responses: {
          201: success('Registered. Tokens are omitted when REQUIRE_EMAIL_VERIFICATION=true', authData),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
          429: errorResponse('TooManyRequests'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in with email and password',
        requestBody: {
          required: true,
          content: json(
            { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string' }, password: { type: 'string' } } },
            { email: 'admin@example.com', password: 'Admin12345' },
          ),
        },
        responses: {
          200: success('Logged in', authData),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          422: errorResponse('ValidationError'),
          429: errorResponse('TooManyRequests'),
        },
      },
    },
    '/auth/refresh-token': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate the refresh token and get a new access token',
        description:
          'Reads the refresh token from the httpOnly `refreshToken` cookie, or from the body for mobile clients. The old token is revoked; reusing it revokes the whole session family.',
        requestBody: { content: json({ type: 'object', properties: { refreshToken: { type: 'string' } } }) },
        responses: { 200: success('Tokens refreshed', authData), 401: errorResponse('Unauthorized') },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke the current refresh token',
        requestBody: { content: json({ type: 'object', properties: { refreshToken: { type: 'string' } } }) },
        responses: { 200: success('Logged out') },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a password reset email',
        description: 'Always returns 200 so that registered emails cannot be discovered.',
        requestBody: { required: true, content: json({ type: 'object', required: ['email'], properties: { email: { type: 'string' } } }) },
        responses: { 200: success('Reset email sent if the account exists'), 422: errorResponse('ValidationError') },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password with the emailed token',
        requestBody: {
          required: true,
          content: json({ type: 'object', required: ['token', 'password'], properties: { token: { type: 'string' }, password: { type: 'string' } } }),
        },
        responses: { 200: success('Password reset; all sessions revoked'), 400: errorResponse('BadRequest'), 422: errorResponse('ValidationError') },
      },
    },
    '/auth/verify-email': {
      post: {
        tags: ['Auth'],
        summary: 'Verify email address with the emailed token',
        requestBody: { required: true, content: json({ type: 'object', required: ['token'], properties: { token: { type: 'string' } } }) },
        responses: { 200: success('Email verified', { type: 'object', properties: { user: ref('User') } }), 400: errorResponse('BadRequest') },
      },
    },
    '/auth/resend-verification': {
      post: {
        tags: ['Auth'],
        summary: 'Resend the verification email',
        requestBody: { required: true, content: json({ type: 'object', required: ['email'], properties: { email: { type: 'string' } } }) },
        responses: { 200: success('Verification email sent if applicable') },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get the authenticated user',
        security: secured,
        responses: { 200: success('Profile', { type: 'object', properties: { user: ref('User') } }), 401: errorResponse('Unauthorized') },
      },
      patch: {
        tags: ['Auth'],
        summary: 'Update the authenticated user profile',
        description: 'A new address replaces the old one completely. Send null to remove the phone or address.',
        security: secured,
        requestBody: { required: true, content: json({ type: 'object', properties: { name: { type: 'string' }, phone: { type: 'string', nullable: true, example: '+1 555 010 0199' }, address: { allOf: [ref('Address')], nullable: true } } }) },
        responses: {
          200: success('Profile updated', { type: 'object', properties: { user: ref('User') } }),
          401: errorResponse('Unauthorized'),
          422: errorResponse('ValidationError'),
        },
      },
    },
    '/auth/me/avatar': {
      patch: {
        tags: ['Auth'],
        summary: 'Upload or replace the avatar (old image is deleted)',
        security: secured,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { type: 'object', required: ['avatar'], properties: { avatar: { type: 'string', format: 'binary' } } },
            },
          },
        },
        responses: {
          200: success('Avatar updated', { type: 'object', properties: { user: ref('User') } }),
          400: errorResponse('BadRequest'),
          401: errorResponse('Unauthorized'),
          413: errorResponse('PayloadTooLarge'),
        },
      },
    },
    '/auth/change-password': {
      patch: {
        tags: ['Auth'],
        summary: 'Change password (other sessions are signed out)',
        security: secured,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            required: ['currentPassword', 'newPassword'],
            properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string' } },
          }),
        },
        responses: { 200: success('Password changed', authData), 401: errorResponse('Unauthorized'), 422: errorResponse('ValidationError') },
      },
    },

    // ---------------- Users ----------------
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List users (admin, manager)',
        security: secured,
        parameters: [
          ...pageParams,
          { name: 'sort', in: 'query', schema: { type: 'string', example: '-createdAt' }, description: 'name, email, role, createdAt, lastLoginAt' },
          { name: 'role', in: 'query', schema: { type: 'string', enum: ROLE_VALUES } },
          { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: {
          200: success('Users', { type: 'array', items: ref('User') }, { paginated: true }),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a user (admin)',
        security: secured,
        requestBody: {
          required: true,
          content: json(
            {
              type: 'object',
              required: ['name', 'email', 'password'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string' },
                password: { type: 'string' },
                phone: { type: 'string', nullable: true, example: '+1 555 010 0199' },
                address: { allOf: [ref('Address')], nullable: true },
                role: { type: 'string', enum: ROLE_VALUES },
                isActive: { type: 'boolean' },
                isEmailVerified: { type: 'boolean' },
              },
            },
            { name: 'Mark Manager', email: 'manager@example.com', password: 'Manager123', role: 'manager' },
          ),
        },
        responses: {
          201: success('User created', ref('User')),
          403: errorResponse('Forbidden'),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
        },
      },
    },
    '/users/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Users'],
        summary: 'Get a user (admin, manager)',
        security: secured,
        responses: { 200: success('User', ref('User')), 403: errorResponse('Forbidden'), 404: errorResponse('NotFound') },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update a user (admin)',
        security: secured,
        requestBody: {
          required: true,
          content: json({
            type: 'object',
            properties: {
              name: { type: 'string' },
              email: { type: 'string' },
              phone: { type: 'string', nullable: true, example: '+1 555 010 0199' },
              address: { allOf: [ref('Address')], nullable: true },
              role: { type: 'string', enum: ROLE_VALUES },
              isActive: { type: 'boolean' },
              isEmailVerified: { type: 'boolean' },
            },
          }),
        },
        responses: {
          200: success('User updated', ref('User')),
          403: errorResponse('Forbidden'),
          404: errorResponse('NotFound'),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Delete a user (admin)',
        security: secured,
        responses: { 204: { description: 'Deleted' }, 403: errorResponse('Forbidden'), 404: errorResponse('NotFound') },
      },
    },

    // ---------------- Countries ----------------
    '/countries': {
      get: {
        tags: ['Countries'],
        summary: 'List countries with search, filters, sorting and pagination',
        parameters: [
          ...pageParams,
          { name: 'sort', in: 'query', schema: { type: 'string', example: '-population,name' }, description: 'name, code, capital, region, population, area, createdAt, updatedAt' },
          { name: 'fields', in: 'query', schema: { type: 'string', example: 'name,code,capital' }, description: 'Fields to return' },
          { name: 'region', in: 'query', schema: { type: 'string', enum: REGIONS } },
          { name: 'continent', in: 'query', schema: { type: 'string', enum: CONTINENTS } },
          { name: 'border', in: 'query', schema: { type: 'string', example: 'MNG' }, description: 'Countries bordering this ISO alpha-3 code' },
          { name: 'subregion', in: 'query', schema: { type: 'string' } },
          { name: 'language', in: 'query', schema: { type: 'string' } },
          { name: 'currency', in: 'query', schema: { type: 'string', example: 'EUR' } },
          { name: 'independent', in: 'query', schema: { type: 'boolean' } },
          { name: 'populationMin', in: 'query', schema: { type: 'number' } },
          { name: 'populationMax', in: 'query', schema: { type: 'number' } },
          { name: 'areaMin', in: 'query', schema: { type: 'number' } },
          { name: 'areaMax', in: 'query', schema: { type: 'number' } },
        ],
        responses: {
          200: success('Countries', { type: 'array', items: ref('Country') }, { paginated: true }),
          422: errorResponse('ValidationError'),
        },
      },
      post: {
        tags: ['Countries'],
        summary: 'Create a country (admin, manager)',
        security: secured,
        requestBody: { required: true, content: json(ref('CountryInput'), countryExample) },
        responses: {
          201: success('Country created', ref('Country')),
          401: errorResponse('Unauthorized'),
          403: errorResponse('Forbidden'),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
        },
      },
    },
    '/countries/code/{code}': {
      get: {
        tags: ['Countries'],
        summary: 'Get a country by ISO alpha-2 or alpha-3 code',
        parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string', example: 'MN' } }],
        responses: { 200: success('Country', ref('Country')), 404: errorResponse('NotFound') },
      },
    },
    '/countries/{id}': {
      parameters: [idParam],
      get: {
        tags: ['Countries'],
        summary: 'Get a country by id',
        responses: { 200: success('Country', ref('Country')), 400: errorResponse('BadRequest'), 404: errorResponse('NotFound') },
      },
      put: {
        tags: ['Countries'],
        summary: 'Replace a country (admin, manager)',
        description: 'Replaces all editable fields. Optional fields left out are cleared. Images are kept.',
        security: secured,
        requestBody: { required: true, content: json(ref('CountryInput')) },
        responses: {
          200: success('Country replaced', ref('Country')),
          403: errorResponse('Forbidden'),
          404: errorResponse('NotFound'),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
        },
      },
      patch: {
        tags: ['Countries'],
        summary: 'Update some fields of a country (admin, manager)',
        security: secured,
        requestBody: { required: true, content: json({ type: 'object', description: 'Any subset of CountryInput' }, { population: 3500000 }) },
        responses: {
          200: success('Country updated', ref('Country')),
          403: errorResponse('Forbidden'),
          404: errorResponse('NotFound'),
          409: errorResponse('Conflict'),
          422: errorResponse('ValidationError'),
        },
      },
      delete: {
        tags: ['Countries'],
        summary: 'Delete a country and its images (admin)',
        security: secured,
        responses: { 204: { description: 'Deleted' }, 403: errorResponse('Forbidden'), 404: errorResponse('NotFound') },
      },
    },
    '/countries/{id}/flag': {
      parameters: [idParam],
      put: {
        tags: ['Countries'],
        summary: 'Upload or replace the flag image (admin, manager)',
        security: secured,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': { schema: { type: 'object', required: ['flag'], properties: { flag: { type: 'string', format: 'binary' } } } },
          },
        },
        responses: {
          200: success('Flag uploaded', ref('Country')),
          400: errorResponse('BadRequest'),
          404: errorResponse('NotFound'),
          413: errorResponse('PayloadTooLarge'),
        },
      },
    },
    '/countries/{id}/images': {
      parameters: [idParam],
      post: {
        tags: ['Countries'],
        summary: 'Add gallery images (admin, manager)',
        description: `Up to ${config.upload.maxFiles} files per request, JPEG/PNG/WebP/GIF, max ${Math.round(config.upload.maxFileSizeBytes / 1024 / 1024)}MB each.`,
        security: secured,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['images'],
                properties: { images: { type: 'array', items: { type: 'string', format: 'binary' } } },
              },
            },
          },
        },
        responses: {
          201: success('Images uploaded', ref('Country')),
          400: errorResponse('BadRequest'),
          404: errorResponse('NotFound'),
          413: errorResponse('PayloadTooLarge'),
        },
      },
    },
    '/countries/{id}/images/{imageId}': {
      parameters: [idParam, { name: 'imageId', in: 'path', required: true, schema: { type: 'string' } }],
      delete: {
        tags: ['Countries'],
        summary: 'Delete a gallery image (admin, manager)',
        security: secured,
        responses: { 200: success('Image deleted', ref('Country')), 404: errorResponse('NotFound') },
      },
    },
  },
};
