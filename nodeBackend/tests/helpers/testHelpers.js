'use strict';

/**
 * Test helpers — shared utilities for creating test fixtures.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

/**
 * Generate a JWT access token for a test user.
 */
function makeToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, tokenVersion: user.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: '15m' },
  );
}

/**
 * Generate a hashed password for seeding.
 */
async function hashPassword(plain = 'Password123!') {
  return bcrypt.hash(plain, 4);
}

/**
 * Build a mock user object for testing.
 */
function mockUser(overrides = {}) {
  return {
    id: 'user-uuid-001',
    email: 'test@church.org',
    role: 'MEMBER',
    isActive: true,
    isEmailVerified: true,
    tokenVersion: 0,
    profile: { id: 'profile-uuid-001', firstName: 'Test', lastName: 'User' },
    ...overrides,
  };
}

function mockAdmin(overrides = {}) {
  return mockUser({ id: 'user-uuid-admin', email: 'admin@church.org', role: 'ADMIN', ...overrides });
}

function mockPastor(overrides = {}) {
  return mockUser({ id: 'user-uuid-pastor', email: 'pastor@church.org', role: 'PASTOR', ...overrides });
}

module.exports = { makeToken, hashPassword, mockUser, mockAdmin, mockPastor };
