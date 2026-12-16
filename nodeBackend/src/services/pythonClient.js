'use strict';

/**
 * HTTP client for the internal Django specialist service.
 * Each request receives a short-lived HS256 service JWT. This is deliberately
 * separate from the access/refresh tokens used to authenticate church users.
 */

const axios = require('axios');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../config/logger');

function createServiceToken() {
  if (!env.SERVICE_JWT_SECRET) {
    throw new Error('SERVICE_JWT_SECRET is required for Express-to-Django requests.');
  }

  return jwt.sign({}, env.SERVICE_JWT_SECRET, {
    algorithm: 'HS256',
    issuer: env.SERVICE_JWT_ISSUER,
    audience: env.SERVICE_JWT_AUDIENCE,
    expiresIn: '60s',
  });
}

const pythonClient = axios.create({
  baseURL: env.PYTHON_SERVICE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Sign every request so tokens are short-lived and are never reused after expiry.
pythonClient.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers.Authorization = `Bearer ${createServiceToken()}`;

  logger.debug({ method: config.method?.toUpperCase(), url: config.url }, 'Python service request');
  return config;
});

pythonClient.interceptors.response.use(
  (response) => {
    logger.debug(
      { status: response.status, url: response.config.url },
      'Python service response',
    );
    return response;
  },
  (error) => {
    logger.warn(
      {
        status: error.response?.status,
        url: error.config?.url,
        message: error.message,
      },
      'Python service error',
    );
    return Promise.reject(error);
  },
);

module.exports = pythonClient;
module.exports.createServiceToken = createServiceToken;
