'use strict';

/**
 * Environment configuration
 * Validates all required environment variables at startup.
 */

// Do not load a developer's .env file during tests. Test setup supplies
// isolated credentials, and external provider credentials must never leak
// into automated test runs.
if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}

function requireEnv(name, defaultVal) {
  const val = process.env[name] ?? defaultVal;
  if (val === undefined || val === null || val === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

const env = {
  // App
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  APP_NAME: process.env.APP_NAME || 'ChurchBackend',

  // Database
  DATABASE_URL: requireEnv('DATABASE_URL', ''),

  // JWT
  JWT_SECRET: requireEnv('JWT_SECRET', ''),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  // CORS
  CORS_ORIGINS: (
    process.env.CORS_ORIGINS ||
    'http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173'
  )
    .split(',')
    .map((o) => o.trim()),

  // Security
  BCRYPT_SALT_ROUNDS: parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10),
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  AUTH_RATE_LIMIT_MAX: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '10', 10),

  // File uploads
  MAX_FILE_SIZE_MB: parseInt(process.env.MAX_FILE_SIZE_MB || '50', 10),
  UPLOAD_DIR: process.env.UPLOAD_DIR || 'uploads',

  // Python service
  PYTHON_SERVICE_URL: process.env.PYTHON_SERVICE_URL || 'http://localhost:8001',
  SERVICE_JWT_SECRET: process.env.SERVICE_JWT_SECRET || '',
  SERVICE_JWT_ISSUER: process.env.SERVICE_JWT_ISSUER || 'church-express',
  SERVICE_JWT_AUDIENCE: process.env.SERVICE_JWT_AUDIENCE || 'church-django',
  // Retained only for the legacy inbound Node middleware; never sent to Django.
  PYTHON_SERVICE_API_KEY: process.env.PYTHON_SERVICE_API_KEY || '',

  // Logging
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  get isDevelopment() {
    return this.NODE_ENV === 'development';
  },
  get isProduction() {
    return this.NODE_ENV === 'production';
  },
  get isTest() {
    return this.NODE_ENV === 'test';
  },
};

module.exports = env;
