'use strict';

const authService = require('./auth.service');
const { success, created } = require('../../utils/response');

async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    return created(res, { data: result, message: result.message });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    return success(res, { data: result, message: 'Login successful' });
  } catch (err) {
    next(err);
  }
}

async function refreshToken(req, res, next) {
  try {
    const tokens = await authService.refreshTokens(req.body.refreshToken);
    return success(res, { data: tokens, message: 'Token refreshed' });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.user.id);
    return success(res, { message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  return success(res, { data: req.user });
}

async function verifyEmail(req, res, next) {
  try {
    await authService.verifyEmail(req.query.token);
    return success(res, { message: 'Email verified successfully' });
  } catch (err) {
    next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const result = await authService.forgotPassword(req.body.email);
    return success(res, { data: result, message: result.message });
  } catch (err) {
    next(err);
  }
}

async function resendVerification(req, res, next) {
  try {
    const result = await authService.resendVerification(req.body.email);
    return success(res, { data: result, message: result.message });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword(req.body.token, req.body.password);
    return success(res, { message: 'Password reset successfully. Please log in.' });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword(
      req.user.id,
      req.body.currentPassword,
      req.body.newPassword,
    );
    return success(res, { message: 'Password changed successfully. Please log in again.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  me,
  verifyEmail,
  forgotPassword,
  resendVerification,
  resetPassword,
  changePassword,
};
