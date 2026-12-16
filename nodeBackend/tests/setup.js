'use strict';

/**
 * Jest test setup — runs before each test file.
 * Sets NODE_ENV and loads test-safe env variables.
 */

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/church_test';
process.env.JWT_SECRET = 'test_jwt_secret_that_is_at_least_64_characters_long_for_testing_purposes_only';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_that_is_at_least_64_characters_long_for_testing_purposes';
process.env.JWT_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.BCRYPT_SALT_ROUNDS = '4'; // Use low rounds for fast tests
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.PYTHON_SERVICE_URL = 'http://localhost:8001';
process.env.SERVICE_JWT_SECRET = 'test_service_jwt_secret_at_least_64_characters_long_for_tests_only';
process.env.SERVICE_JWT_ISSUER = 'church-express';
process.env.SERVICE_JWT_AUDIENCE = 'church-django';
process.env.PYTHON_SERVICE_API_KEY = 'test-internal-key';
