'use strict';

const jwt = require('jsonwebtoken');
const { prisma } = require('../config/database');
const env = require('../config/env');
const { AuthenticationError } = require('../errors/AppError');

/**
 * Verifies the JWT access token and attaches the user to req.user.
 * Expects the token in the Authorization header as: Bearer <token>
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('No token provided');
    }

    const token = authHeader.slice(7);

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AuthenticationError('Token expired');
      }
      throw new AuthenticationError('Invalid token');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
        tokenVersion: true,
        profile: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new AuthenticationError('Account not found or inactive');
    }
    if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw new AuthenticationError('Session has been revoked. Please log in again.');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Optional authentication — attaches user if token is present but does not fail if missing.
 */
async function optionalAuthenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  return authenticate(req, _res, next);
}

module.exports = { authenticate, optionalAuthenticate };
