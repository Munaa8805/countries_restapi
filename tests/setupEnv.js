import os from 'node:os';
import path from 'node:path';

// Runs before each test file. Values set here win over .env (dotenv never overrides),
// and empty strings disable Cloudinary/SMTP so tests never touch external services.
Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'test-access-secret-that-is-at-least-32-characters',
  JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-at-least-32-characters',
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '7d',
  BCRYPT_SALT_ROUNDS: '4',
  RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
  CLIENT_URL: 'http://localhost:5173',
  PUBLIC_URL: 'http://localhost:5000',
  REQUIRE_EMAIL_VERIFICATION: 'false',
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  SMTP_HOST: '',
  MAX_FILE_SIZE_MB: '1',
  MAX_FILES_PER_UPLOAD: '3',
  UPLOAD_DIR: path.join(os.tmpdir(), `country-restapi-test-uploads-${process.pid}`),
});
