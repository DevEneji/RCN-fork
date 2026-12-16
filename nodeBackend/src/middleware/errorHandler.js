'use strict';

const logger = require('../config/logger');
const { AppError } = require('../errors/AppError');
const env = require('../config/env');

/**
 * Centralized error handler middleware.
 * Must be registered LAST in Express middleware chain.
 */
function errorHandler(err, req, res, _next) {
  // Never log query strings: verification and password-reset tokens arrive in query params.
  const safeUrl = (req.originalUrl || req.url || '').split('?')[0];
  if (err.isOperational) {
    logger.warn({ err, method: req.method, url: safeUrl }, err.message);
  } else {
    logger.error({ err, method: req.method, url: safeUrl }, 'Unhandled error');
  }

  // Prisma errors
  if (err.code === 'P2002') {
    return res.status(409).json({
      success: false,
      message: 'A resource with this value already exists',
      code: 'CONFLICT',
      errors: [],
    });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      message: 'Resource not found',
      code: 'NOT_FOUND',
      errors: [],
    });
  }

  // JWT errors (in case they bypass authenticate middleware)
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      message: 'Invalid token',
      code: 'AUTHENTICATION_ERROR',
      errors: [],
    });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Token expired',
      code: 'AUTHENTICATION_ERROR',
      errors: [],
    });
  }

  // Operational app errors
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors || [],
    });
  }

  // Unknown / programming errors
  const status = 500;
  const response = {
    success: false,
    message: 'An unexpected error occurred',
    code: 'INTERNAL_ERROR',
    errors: [],
  };

  // Only expose stack traces in development
  if (env.isDevelopment) {
    response.stack = err.stack;
    response.detail = err.message;
  }

  return res.status(status).json(response);
}

module.exports = { errorHandler };
