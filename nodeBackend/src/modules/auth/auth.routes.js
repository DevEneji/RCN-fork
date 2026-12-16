'use strict';

const express = require('express');
const router = express.Router();
const controller = require('./auth.controller');
const { validate } = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const { authLimiter } = require('../../middleware/rateLimiter');
const {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require('./auth.validation');

/**
 * @openapi
 * tags:
 *   name: Auth
 *   description: Authentication and token management
 */

// POST /api/v1/auth/register
router.post('/register', authLimiter, validate({ body: registerSchema }), controller.register);

// POST /api/v1/auth/login
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);

// POST /api/v1/auth/refresh
router.post('/refresh', validate({ body: refreshTokenSchema }), controller.refreshToken);

// POST /api/v1/auth/logout  (protected)
router.post('/logout', authenticate, controller.logout);

// GET  /api/v1/auth/me  (protected)
router.get('/me', authenticate, controller.me);

// GET  /api/v1/auth/verify-email?token=...
router.get('/verify-email', controller.verifyEmail);

// POST /api/v1/auth/forgot-password
router.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), controller.forgotPassword);

// POST /api/v1/auth/resend-verification
router.post('/resend-verification', authLimiter, validate({ body: resendVerificationSchema }), controller.resendVerification);

// POST /api/v1/auth/reset-password
router.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword);

// POST /api/v1/auth/change-password  (protected)
router.post('/change-password', authenticate, validate({ body: changePasswordSchema }), controller.changePassword);

module.exports = router;
