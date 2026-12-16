'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { prisma } = require('../../config/database');
const env = require('../../config/env');
const { AuthenticationError, ConflictError, BadRequestError, NotFoundError } = require('../../errors/AppError');
const logger = require('../../config/logger');

function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a JWT access token.
 */
function generateAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN },
  );
}

/**
 * Generate a JWT refresh token.
 */
function generateRefreshToken(user) {
  return jwt.sign(
    { sub: user.id },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN },
  );
}

/**
 * Register a new user with profile.
 */
async function register({ email, password, firstName, lastName, phone }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      profile: {
        create: { firstName, lastName, phone },
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      isEmailVerified: true,
      profile: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  logger.info({ userId: user.id }, 'User registered');

  return {
    user,
    message: 'Registration successful. Email verification delivery is currently unavailable. You can log in.',
  };
}

/**
 * Log in a user and return access + refresh tokens.
 */
async function login({ email, password }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      role: true,
      passwordHash: true,
      isActive: true,
      tokenVersion: true,
      profile: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  if (!user) {
    // Use the same error message to prevent user enumeration
    throw new AuthenticationError('Invalid email or password');
  }

  if (!user.isActive) {
    throw new AuthenticationError('Your account has been deactivated. Contact an administrator.');
  }

  const passwordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatch) {
    throw new AuthenticationError('Invalid email or password');
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  const refreshHash = await bcrypt.hash(refreshToken, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      refreshTokenHash: refreshHash,
      lastLoginAt: new Date(),
    },
  });

  logger.info({ userId: user.id }, 'User logged in');

  const { passwordHash: _passwordHash, ...safeUser } = user;

  return {
    accessToken,
    refreshToken,
    user: safeUser,
  };
}

/**
 * Refresh access token using a valid refresh token.
 */
async function refreshTokens(refreshToken) {
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new AuthenticationError('Invalid or expired refresh token');
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      tokenVersion: true,
      refreshTokenHash: true,
      profile: { select: { id: true, firstName: true, lastName: true } },
    },
  });

  if (!user || !user.isActive || !user.refreshTokenHash) {
    throw new AuthenticationError('Invalid refresh token');
  }

  const tokenValid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
  if (!tokenValid) {
    throw new AuthenticationError('Invalid refresh token');
  }

  const newAccessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);
  const newRefreshHash = await bcrypt.hash(newRefreshToken, 10);

  // Compare-and-swap prevents two concurrent refresh requests from both rotating
  // the same stored token successfully.
  const rotation = await prisma.user.updateMany({
    where: { id: user.id, isActive: true, refreshTokenHash: user.refreshTokenHash },
    data: { refreshTokenHash: newRefreshHash },
  });
  if (rotation.count !== 1) {
    throw new AuthenticationError('Refresh token has already been used');
  }

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}

/**
 * Logout — invalidate the refresh token.
 */
async function logout(userId) {
  await prisma.user.update({
    where: { id: userId },
    data: { refreshTokenHash: null, tokenVersion: { increment: 1 } },
  });
  logger.info({ userId }, 'User logged out');
}

/**
 * Verify email address via token.
 */
async function verifyEmail(token) {
  if (!token || typeof token !== 'string') {
    throw new BadRequestError('Invalid or expired verification token');
  }
  const tokenHash = hashOpaqueToken(token);
  const now = new Date();
  const user = await prisma.user.findUnique({
    where: { emailVerifyToken: tokenHash },
    select: { id: true, isEmailVerified: true, emailVerifyTokenExpiry: true },
  });

  if (!user || user.isEmailVerified || !user.emailVerifyTokenExpiry || user.emailVerifyTokenExpiry <= now) {
    throw new BadRequestError('Invalid or expired verification token');
  }

  const consumed = await prisma.user.updateMany({
    where: { id: user.id, emailVerifyToken: tokenHash, emailVerifyTokenExpiry: { gt: now }, isEmailVerified: false },
    data: { isEmailVerified: true, emailVerifyToken: null, emailVerifyTokenExpiry: null },
  });
  if (consumed.count !== 1) {
    throw new BadRequestError('Invalid or expired verification token');
  }

  logger.info({ userId: user.id }, 'Email verified');
}

/** Send another verification link without revealing whether an account exists. */
async function resendVerification() {
  return {
    message: 'Email delivery is currently unavailable. Please contact the church administrator for assistance.',
  };
}

/**
 * Initiate a password reset — generate a token and "send" an email.
 */
async function forgotPassword() {
  return {
    message: 'Password recovery by email is currently unavailable. Please contact the church administrator for assistance.',
  };
}

/**
 * Reset password using the token from the email.
 */
async function resetPassword(token, password) {
  const user = await prisma.user.findUnique({
    where: { resetToken: hashOpaqueToken(token) },
    select: { id: true, resetTokenExpiry: true },
  });

  if (!user || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
    throw new BadRequestError('Invalid or expired password reset token');
  }

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

  const consumed = await prisma.user.updateMany({
    where: { id: user.id, resetToken: hashOpaqueToken(token), resetTokenExpiry: { gt: new Date() } },
    data: {
      passwordHash,
      resetToken: null,
      resetTokenExpiry: null,
      refreshTokenHash: null, // Invalidate all refresh sessions
      tokenVersion: { increment: 1 }, // Revoke already-issued access tokens
    },
  });
  if (consumed.count !== 1) {
    throw new BadRequestError('Invalid or expired password reset token');
  }

  logger.info({ userId: user.id }, 'Password reset');
}

/**
 * Change password for an authenticated user.
 */
async function changePassword(userId, currentPassword, newPassword) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });

  if (!user) throw new NotFoundError('User');

  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!match) throw new AuthenticationError('Current password is incorrect');

  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_SALT_ROUNDS);

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, refreshTokenHash: null, resetToken: null, resetTokenExpiry: null, tokenVersion: { increment: 1 } },
  });

  logger.info({ userId }, 'Password changed');
}

module.exports = {
  register,
  login,
  refreshTokens,
  logout,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
};
