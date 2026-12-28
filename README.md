# Country REST API

A production-ready REST API for managing countries, built with **Node.js, Express 5 and MongoDB (Mongoose)**.
It includes JWT authentication with rotating refresh tokens, role-based access control, image uploads (Cloudinary or local disk), Zod validation, centralized error handling, Swagger docs and a Jest + Supertest test suite.

It is designed to be consumed by web (React) and mobile (React Native) clients.

---

## Features

- **Auth:** register, login, logout, refresh-token rotation with reuse detection, forgot/reset password, email verification, profile, avatar upload, change password
- **RBAC:** `admin`, `manager`, `user`
- **Countries:** full CRUD (`PUT` replace and `PATCH` update), search, filtering, sorting, field selection and pagination, lookup by ISO code, flag and gallery images
- **Electronics store:** products with specs, sale prices, stock and image galleries, reviews, favorites, cart, saved cards (display details only), and orders with stock control
- **Users:** admin management, with read access for managers
- **Security:** Helmet, CORS allow-list, rate limiting (global plus stricter on auth), body size limits, NoSQL-injection protection, bcrypt, hashed reset/verification/refresh tokens, magic-byte image validation, httpOnly refresh cookie
- **Consistent responses:** `{ success, message, data, pagination }` / `{ success, message, errors }`
- **Docs:** Swagger UI at `/api-docs`, raw OpenAPI at `/api-docs.json`
- **Tests:** 102 tests against an in-memory MongoDB

## Tech stack

| Concern        | Library                                          |
| -------------- | ------------------------------------------------ |
| Server         | Express 5                                        |
| Database / ODM | MongoDB + Mongoose 9                             |
| Auth           | jsonwebtoken, bcrypt, cookie-parser              |
| Validation     | Zod 4                                            |
| Uploads        | Multer (memory) + Cloudinary, or local fallback  |
| Security       | helmet, cors, express-rate-limit                 |
| Logging        | winston + morgan                                 |
| Email          | nodemailer (optional; logs emails when no SMTP)  |
| Docs           | swagger-ui-express (OpenAPI 3)                   |
| Testing        | Jest, Supertest, mongodb-memory-server           |

## Getting started

### Prerequisites

- Node.js **20.19+** (tested on 24)
- MongoDB 6+ running locally, or a MongoDB Atlas connection string

### Installation

```bash
npm install
cp .env.example .env      # then edit values
```

Generate strong JWT secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Run

```bash
npm run dev      # development with auto-reload (nodemon)
npm start        # production (set NODE_ENV=production)
npm run seed:categories  # add store categories from data/categories.json (never changes existing ones)
npm run seed:products  # add categories and sample store products (never overwrites existing ones)
npm run delete:products  # show how many products would be deleted; add "-- --yes" to delete them all
npm run seed     # create an admin user + import data/countries.json (safe to re-run)
```

Default seed admin: `admin@example.com` / `Admin12345` (override with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`). **Change it before deploying.**

### Seed data

`data/countries.json` holds 253 source records in a REST Countries-like format (`name.common`, `flags`, `currencies` as an object, and so on). `scripts/lib/normalizeCountries.js` converts them to the Country model:

| Source | Stored as |
| --- | --- |
| `flags.png` URL (`flagcdn.com/w320/mn.png`) | `code` (`MN`); Afghanistan comes from an override list |
| `flags.{png,svg,alt}` | `flag.{url,svg,alt}` |
| `name.common` / `name.official` / `name.nativeName` | `name` / `officialName` / `nativeNames[]` |
| `continents[0]` | `region` (North/South America → `Americas`, Antarctica → `Antarctic`); the full list is kept in `continents` |
| `capital[]` | `capital` (multiple capitals joined: `"Pretoria, Bloemfontein, Cape Town"`) |
| `currencies{}` / `languages{}` | `currencies[{code,name,symbol}]` / `languages[]` |
| `borders`, `area`, `population`, `independent`, `yearlyData`, `touristDestinations` | the same fields (`independent` → `isIndependent`) |
| `_id` | kept for newly inserted countries |

The three incomplete rows (*Democratic Republic of the Congo*, *Czech Republic*, *Federated States of Micronesia*) are duplicates of complete records with the same official name. Their `yearlyData` is merged into those records, so **250 countries** are imported.

```bash
npm run seed                          # upsert by ISO code; existing countries are updated
npm run seed -- --reset               # delete all countries first, then import
npm run seed -- --file path/to/x.json # import another file (array or { "data": [...] })
```

Every record is validated before anything is written: if one is invalid, nothing is imported. The seed writes to the database in `MONGODB_URI`.

- API base: `http://localhost:5050/api/v1`
- Docs: `http://localhost:5050/api-docs`
- Health: `GET /api/v1/health`

### Test

```bash
npm test               # all tests (in-memory MongoDB; your database is never touched)
npm run test:coverage  # with coverage report
```

The first run downloads a MongoDB binary for `mongodb-memory-server`, which takes about a minute.

### Postman

The `postman/` folder contains:

| File | Purpose |
| --- | --- |
| `Country-REST-API.postman_collection.json` | 54 requests in 7 folders, each with test assertions |
| `Country-REST-API.local.postman_environment.json` | `baseUrl`, `adminEmail`, `adminPassword` |
| `flag.png`, `gallery-*.png` | Sample images for the upload requests |

**In the Postman app**

1. Start the API: `npm run seed` then `npm run dev`.
2. **Import** both JSON files (drag them into Postman).
3. Select the **Country REST API - Local** environment (top-right).
4. Send **1. Auth → Login (admin)**. The access and refresh tokens are saved automatically, and every protected request uses `Bearer {{accessToken}}` (collection-level auth).
5. Or run everything at once: right-click the collection, choose **Run collection**, then **Run**.
   - The folders are ordered so the run creates its own manager, country and images, then deletes them at the end, so you can rerun it as often as you like.
   - For the upload requests, set the Postman working directory to the `postman/` folder (Settings → General → *Working directory*), or reselect the files in each request's **Body** tab.

**From the command line** (with the API running):

```bash
npm run test:postman
```

When an access token expires (15 minutes), send **Login (admin)** again, or **Refresh token (rotate)**.

## Environment variables

See [`.env.example`](.env.example) for the full list. The important ones:

| Variable | Description | Default |
| --- | --- | --- |
| `NODE_ENV` | `development`, `production` or `test` | `development` |
| `PORT` | HTTP port (avoid 5000 on macOS — AirPlay uses it) | `5050` |
| `MONGODB_URI` | Local or Atlas connection string | `mongodb://127.0.0.1:27017/country_restapi` |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | **Required**, at least 32 characters | – |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | Token lifetimes | `15m` / `7d` |
| `CLIENT_URL` | Comma-separated allowed browser origins | `http://localhost:5173` |
| `COOKIE_SAME_SITE` | `lax`, `strict` or `none` (use `none` for cross-site frontends over HTTPS) | `lax` |
| `TRUST_PROXY` | Number of proxies in front of the app (needed for correct client IPs and rate limits) | `0` |
| `CLOUDINARY_*` | When all three are set, images go to Cloudinary; otherwise to `UPLOAD_DIR` | – |
| `MAX_FILE_SIZE_MB` / `MAX_FILES_PER_UPLOAD` | Upload limits | `5` / `5` |
| `REQUIRE_EMAIL_VERIFICATION` | Block login until the email is verified | `false` |
| `SMTP_*`, `EMAIL_FROM` | Outgoing email. Without `SMTP_HOST`, emails (with links) are written to the log | – |

The configuration is validated at startup with Zod. The app refuses to start when a required value is missing or invalid.

## Project structure

```text
src/
├── config/          environment (validated), database, cloudinary
├── constants/       roles, regions, pagination limits, HTTP codes
├── controllers/     thin request/response handlers
├── services/        business logic (auth, token, user, country, email)
│   └── storage/     image storage abstraction: cloudinary | local
├── models/          Mongoose schemas (User, Country, RefreshToken, image sub-schema)
├── routes/          Express routers (+ /health)
├── middleware/      auth, roles, validation, sanitize, upload, rate limit, errors
├── validators/      Zod request schemas
├── utils/           ApiError, ApiResponse, asyncHandler, JWT helpers, query helpers, logger
├── docs/            OpenAPI specification
├── app.js           Express app factory (used by server and tests)
└── server.js        DB connection, HTTP server, graceful shutdown
scripts/seed.js      seed: admin user + country import
scripts/lib/         data normalization for the seed
data/countries.json  source country data
tests/               Jest + Supertest integration tests
```

### Architecture decisions

- **Layers: Route → Middleware → Controller → Service → Model.** Controllers only read the validated input, call a service and send the response. All business rules live in services, so they can be reused and tested independently.
- **`createApp()` factory.** The app is built without opening a port or connecting to a database, so tests can import it directly.
- **Zod at the edge.** Every body, param and query is parsed through a schema. Unknown fields are stripped (for example, a client cannot self-assign `role` at registration), values are coerced and trimmed, and `limit` is capped at 100. Validation failures return **422** with per-field errors.
- **Defense in depth against NoSQL injection.** Keys starting with `$` or containing `.` are stripped from request bodies, Zod rejects non-string values, and Mongoose `sanitizeFilter` is enabled globally. Operators built by the server are explicitly marked with `mongoose.trusted()`.
- **Short-lived access tokens with rotating refresh tokens.** Refresh tokens are stored hashed (SHA-256) with a *family* id. Each refresh revokes the old token. Presenting an already-revoked token is treated as theft, and the whole family is revoked. Changing or resetting the password, deactivating an account or changing a role revokes all of that user's sessions.
- **Refresh token delivery for web and mobile.** Browsers get an `httpOnly` cookie scoped to `/api/v1/auth`. Mobile clients can read `refreshToken` from the response body and send it back in the body.
- **Storage abstraction.** `services/storage` picks Cloudinary when credentials exist and local disk otherwise, so development and tests need no cloud account. Uploads are verified by magic bytes, not just by the declared MIME type. When an image is replaced, the new one is uploaded first and the old one is deleted only after the database update succeeds. Failed saves remove the orphaned upload.
- **Anti-enumeration.** Login returns the same error, with similar timing, for unknown emails and wrong passwords. `forgot-password` and `resend-verification` always return 200.

## Roles and permissions

| Action | Public | user | manager | admin |
| --- | :-: | :-: | :-: | :-: |
| Read countries | ✅ | ✅ | ✅ | ✅ |
| Create / update countries, manage images | | | ✅ | ✅ |
| Delete countries | | | | ✅ |
| Read products, categories and reviews | ✅ | ✅ | ✅ | ✅ |
| Cart, favorites, own saved cards, own orders, write reviews | | ✅ | ✅ | ✅ |
| Create / update products and categories, see all orders, change order status | | | ✅ | ✅ |
| Delete products and categories | | | | ✅ |
| Own profile (`/auth/me`) | | ✅ | ✅ | ✅ |
| List / view users | | | ✅ | ✅ |
| Create / update / delete users | | | | ✅ |

Admins cannot demote, deactivate or delete themselves.

## API reference

Base URL: `/api/v1`. 🔒 means `Authorization: Bearer <accessToken>` is required.

### Auth

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/auth/register` | Register (`name`, `email`, `password`) |
| POST | `/auth/login` | Log in, returns `accessToken`, `refreshToken` and `user`, and sets the refresh cookie |
| POST | `/auth/refresh-token` | Rotate tokens (cookie, or `{ refreshToken }` in the body) |
| POST | `/auth/logout` | Revoke the refresh token |
| POST | `/auth/forgot-password` | Email a reset link |
| POST | `/auth/reset-password` | `{ token, password }` |
| POST | `/auth/verify-email` | `{ token }` |
| POST | `/auth/resend-verification` | `{ email }` |
| GET 🔒 | `/auth/me` | Current user |
| PATCH 🔒 | `/auth/me` | Update profile (`name`, `phone`, `address`) |
| PATCH 🔒 | `/auth/me/avatar` | multipart `avatar` (replaces the old one) |
| PATCH 🔒 | `/auth/change-password` | `{ currentPassword, newPassword }` |

### Users (🔒)

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| GET | `/users` | admin, manager | `page`, `limit`, `sort`, `search`, `role`, `isActive` |
| GET | `/users/:id` | admin, manager | |
| POST | `/users` | admin | Create a user with any role |
| PATCH | `/users/:id` | admin | `name`, `email`, `phone`, `address`, `role`, `isActive`, `isEmailVerified` |
| DELETE | `/users/:id` | admin | 204 |

`phone` is 7 to 15 digits with an optional leading `+`; spaces, dots, dashes and brackets are allowed. `null` removes it.

`address` is `{ streetAddress, aptSuite, city, state, zipCode, country }`. `streetAddress`, `city` and `country` (two-letter code, e.g. `US`) are required; the rest are optional. Updating it replaces the whole address, and `null` removes it.

### Countries

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| GET | `/countries` | public | List with search, filters, sort and pagination |
| GET | `/countries/:id` | public | Includes `createdBy` / `updatedBy` |
| GET | `/countries/code/:code` | public | ISO alpha-2 or alpha-3 (`MN` / `MNG`) |
| POST 🔒 | `/countries` | admin, manager | Create |
| PUT 🔒 | `/countries/:id` | admin, manager | Replace (omitted optional fields are cleared) |
| PATCH 🔒 | `/countries/:id` | admin, manager | Partial update |
| DELETE 🔒 | `/countries/:id` | admin | Deletes the country and its images, 204 |
| PUT 🔒 | `/countries/:id/flag` | admin, manager | multipart `flag`, replaces the old flag |
| POST 🔒 | `/countries/:id/images` | admin, manager | multipart `images` (multiple files), at most 10 per country |
| DELETE 🔒 | `/countries/:id/images/:imageId` | admin, manager | |

**List query parameters:**

| Param | Example | Notes |
| --- | --- | --- |
| `page`, `limit` | `page=2&limit=10` | `limit` is capped at 100. Empty parameters (`?region=`) are ignored |
| `search` | `search=ulaan` | Case-insensitive match on name, official name or capital, or an exact code |
| `sort` | `sort=-population,name` | Fields: name, code, capital, region, population, area, createdAt, updatedAt |
| `fields` | `fields=name,capital,flag` | Field selection |
| `region` | `region=Europe` | Africa, Americas, Antarctic, Asia, Europe, Oceania |
| `continent` | `continent=South America` | Africa, Antarctica, Asia, Europe, North America, Oceania, South America |
| `border` | `border=MNG` | Countries that border this ISO alpha-3 code |
| `subregion`, `language` | `language=french` | Partial match |
| `currency` | `currency=EUR` | |
| `independent` | `independent=true` | |
| `populationMin/Max`, `areaMin/Max` | `populationMin=1000000` | |

### Store

| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| GET | `/categories`, `/categories/:id` | public | Each with its `productCount` |
| POST 🔒 | `/categories` | admin, manager | `{ name, description? }` |
| PATCH 🔒 | `/categories/:id` | admin, manager | Renaming also updates its products |
| DELETE 🔒 | `/categories/:id` | admin | Only when it has no products |
| GET | `/products` | public | `search`, `category`, `categoryId`, `sameCategoryAs` (product id), `brand`, `priceMin/Max`, `ratingMin`, `inStock`, `onSale`, `sort`, `fields`, `page`, `limit` |
| GET | `/products/:id` | public | Product details |
| POST 🔒 | `/products` | admin, manager | Create |
| PATCH 🔒 | `/products/:id` | admin, manager | Partial update |
| DELETE 🔒 | `/products/:id` | admin | Also deletes images, reviews and favorites |
| POST 🔒 | `/products/:id/images` | admin, manager | multipart `images`, at most 10 per product |
| DELETE 🔒 | `/products/:id/images/:imageId` | admin, manager | |
| GET | `/products/:id/reviews` | public | Newest first |
| POST 🔒 | `/products/:id/reviews` | any | `{ rating, comment? }`, once per user |
| DELETE 🔒 | `/products/:id/reviews/:reviewId` | author, admin, manager | |
| GET, DELETE 🔒 | `/cart` | any | Read or empty the cart |
| POST 🔒 | `/cart/items` | any | `{ productId, quantity? }` |
| PATCH, DELETE 🔒 | `/cart/items/:productId` | any | `{ quantity }` / remove |
| GET 🔒 | `/favorites` | any | |
| PUT, DELETE 🔒 | `/favorites/:productId` | any | Safe to repeat |
| GET 🔒 | `/cards`, `/cards/:id` | any | Own saved cards, default first |
| POST 🔒 | `/cards` | any | `{ cardholderName, brand, last4, expMonth, expYear, isDefault? }`, at most 10 |
| PATCH 🔒 | `/cards/:id` | any | `cardholderName`, `expMonth`, `expYear`, `isDefault: true` |
| DELETE 🔒 | `/cards/:id` | any | The newest remaining card becomes the default |
| POST 🔒 | `/orders` | any | `{ shippingAddress }`; orders the whole cart |
| GET 🔒 | `/orders`, `/orders/:id` | any | Own orders; staff see all |
| POST 🔒 | `/orders/:id/cancel` | owner, admin, manager | Before shipping; restocks |
| PATCH 🔒 | `/orders/:id/status` | admin, manager | `pending → confirmed → shipped → delivered`, or `cancelled` |

A product has both a `category` (name) and a `categoryId`. Send either one and the API fills in the other. Run `npm run seed:categories` once to create the categories in `data/categories.json`; until then new products are refused.

Saved cards are for display only and cannot be charged. The full card number and CVV are never stored, and requests that contain them are refused. `brand` is `visa`, `mastercard`, `amex` or `discover`.

Prices are in USD. Orders do not take payment, and totals do not include tax or shipping fees.

### Example requests

```bash
# Login
curl -X POST http://localhost:5050/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin12345"}'

# Search and filter
curl 'http://localhost:5050/api/v1/countries?region=Europe&sort=-population&fields=name,capital,population'

# Create
curl -X POST http://localhost:5050/api/v1/countries \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Mongolia","code":"MN","code3":"MNG","capital":"Ulaanbaatar","region":"Asia","population":3398366}'

# Upload a flag
curl -X PUT http://localhost:5050/api/v1/countries/<id>/flag \
  -H "Authorization: Bearer $TOKEN" -F 'flag=@./mn.png'
```

### Response format

```json
{
  "success": true,
  "message": "Countries retrieved successfully",
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 8, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "body.email", "message": "Email is invalid" }]
}
```

Status codes: 200, 201, 204, 400 (bad input or malformed JSON or file), 401, 403, 404, 409 (duplicate), 413 (too large), 422 (validation), 429 (rate limited), 500. In production, 500 responses never include stack traces or database details. In development, stack traces are included to help debugging.

## Client integration notes

- **React (browser):** send requests with `credentials: 'include'` (or axios `withCredentials: true`) so the refresh cookie is stored and sent. Keep the access token in memory. When you get a 401 with `Token has expired`, call `/auth/refresh-token` and retry the request.
- **React Native:** store `refreshToken` from the login response in secure storage (Keychain/Keystore), and send it as `{ refreshToken }` to `/auth/refresh-token` and `/auth/logout`.
- If the frontend is on a different site than the API, set `COOKIE_SAME_SITE=none` and serve over HTTPS.

## Production checklist

- `NODE_ENV=production` and unique, strong JWT secrets
- `TRUST_PROXY=1` (or your proxy count) behind a load balancer
- Configure Cloudinary. Local disk storage does not survive across multiple instances or ephemeral filesystems.
- Configure SMTP if password reset or verification is needed
- Change the seed admin password
- Indexes are created automatically only outside production. Create them once with `Model.syncIndexes()` or through Atlas. `npm run seed:products` creates the store's indexes, including the unique ones for categories, SKUs, carts, reviews, favorites and saved cards.

## License

MIT
