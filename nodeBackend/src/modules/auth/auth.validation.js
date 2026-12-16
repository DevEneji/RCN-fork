'use strict';

const Joi = require('joi');

const registerSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().label('Email'),
  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .required()
    .label('Password')
    .messages({
      'string.pattern.base':
        'Password must contain at least one uppercase letter, one lowercase letter, and one number',
    }),
  firstName: Joi.string().trim().min(2).max(100).required().label('First name'),
  lastName: Joi.string().trim().min(2).max(100).required().label('Last name'),
  phone: Joi.string().trim().max(20).optional().label('Phone'),
});

const loginSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().label('Email'),
  password: Joi.string().required().label('Password'),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required().label('Refresh token'),
});

const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().label('Email'),
});

const resendVerificationSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().label('Email'),
});

const resetPasswordSchema = Joi.object({
  token: Joi.string().required().label('Reset token'),
  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .required()
    .label('Password')
    .messages({
      'string.pattern.base':
        'Password must contain at least one uppercase letter, one lowercase letter, and one number',
    }),
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().label('Current password'),
  newPassword: Joi.string()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .required()
    .label('New password')
    .messages({
      'string.pattern.base':
        'Password must contain at least one uppercase letter, one lowercase letter, and one number',
    }),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
