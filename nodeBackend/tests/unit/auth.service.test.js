'use strict';

/**
 * Auth service unit tests.
 * Uses Jest mocks for Prisma and bcrypt to avoid requiring a real database.
 */

const bcrypt = require('bcryptjs');

// Mock Prisma before requiring auth service
jest.mock('../../src/config/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
}));

jest.mock('../../src/config/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

const { prisma } = require('../../src/config/database');
const authService = require('../../src/modules/auth/auth.service');
const {
  ConflictError,
  AuthenticationError,
  BadRequestError,
} = require('../../src/errors/AppError');

describe('Auth Service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  // ─── REGISTER ───────────────────────────────────────────────
  describe('register()', () => {
    it('should register a new user and return user data', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'uuid-001',
        email: 'new@church.org',
        role: 'MEMBER',
        isEmailVerified: false,
        profile: { id: 'p-001', firstName: 'Jane', lastName: 'Doe' },
      });

      const result = await authService.register({
        email: 'new@church.org',
        password: 'Password123!',
        firstName: 'Jane',
        lastName: 'Doe',
      });

      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      expect(result.user.email).toBe('new@church.org');
      expect(prisma.user.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.not.objectContaining({
          emailVerifyToken: expect.anything(),
          emailVerifyTokenExpiry: expect.anything(),
        }),
      }));
      expect(result.message).toMatch(/email verification delivery is currently unavailable/i);
    });

    it('should throw ConflictError if email already exists', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing-uuid' });

      await expect(
        authService.register({
          email: 'exists@church.org',
          password: 'Password123!',
          firstName: 'Bob',
          lastName: 'Doe',
        }),
      ).rejects.toThrow(ConflictError);

      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  // ─── LOGIN ──────────────────────────────────────────────────
  describe('login()', () => {
    it('should return tokens for valid credentials', async () => {
      const passwordHash = await bcrypt.hash('Password123!', 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001',
        email: 'user@church.org',
        role: 'MEMBER',
        passwordHash,
        isActive: true,
        profile: { id: 'p-001', firstName: 'John', lastName: 'Doe' },
      });
      prisma.user.update.mockResolvedValue({});

      const result = await authService.login({
        email: 'user@church.org',
        password: 'Password123!',
      });

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user.email).toBe('user@church.org');
      expect(result.user.passwordHash).toBeUndefined(); // Never exposed
    });

    it('should throw AuthenticationError for wrong password', async () => {
      const passwordHash = await bcrypt.hash('CorrectPassword1!', 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001',
        email: 'user@church.org',
        role: 'MEMBER',
        passwordHash,
        isActive: true,
        profile: { id: 'p-001', firstName: 'John', lastName: 'Doe' },
      });

      await expect(
        authService.login({ email: 'user@church.org', password: 'WrongPassword1!' }),
      ).rejects.toThrow(AuthenticationError);
    });

    it('should throw AuthenticationError for non-existent email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        authService.login({ email: 'ghost@church.org', password: 'Password123!' }),
      ).rejects.toThrow(AuthenticationError);
    });

    it('should throw AuthenticationError for inactive account', async () => {
      const passwordHash = await bcrypt.hash('Password123!', 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001',
        email: 'inactive@church.org',
        role: 'MEMBER',
        passwordHash,
        isActive: false,
        profile: { id: 'p-001', firstName: 'John', lastName: 'Doe' },
      });

      await expect(
        authService.login({ email: 'inactive@church.org', password: 'Password123!' }),
      ).rejects.toThrow(AuthenticationError);
    });
  });

  // ─── FORGOT PASSWORD ─────────────────────────────────────────
  describe('forgotPassword()', () => {
    it('reports that email-based recovery is unavailable without looking up an account', async () => {
      const result = await authService.forgotPassword('user@church.org');

      expect(result.message).toMatch(/password recovery by email is currently unavailable/i);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  // ─── LOGOUT ───────────────────────────────────────────────────
  describe('logout()', () => {
    it('invalidates refresh and already-issued access tokens', async () => {
      prisma.user.update.mockResolvedValue({});
      await authService.logout('uuid-001');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'uuid-001' },
        data: { refreshTokenHash: null, tokenVersion: { increment: 1 } },
      });
    });
  });

  // ─── EMAIL VERIFICATION ───────────────────────────────────────
  describe('verifyEmail()', () => {
    it('rejects an expired verification token', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001', isEmailVerified: false,
        emailVerifyTokenExpiry: new Date(Date.now() - 1000),
      });
      await expect(authService.verifyEmail('expired-token')).rejects.toThrow(BadRequestError);
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('consumes a valid verification token atomically', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001', isEmailVerified: false,
        emailVerifyTokenExpiry: new Date(Date.now() + 3600000),
      });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      await authService.verifyEmail('valid-verification-token');
      expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'uuid-001', emailVerifyToken: expect.any(String) }),
        data: { isEmailVerified: true, emailVerifyToken: null, emailVerifyTokenExpiry: null },
      }));
    });

    it('rejects a token already consumed by another request', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001', isEmailVerified: false,
        emailVerifyTokenExpiry: new Date(Date.now() + 3600000),
      });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(authService.verifyEmail('valid-verification-token')).rejects.toThrow(BadRequestError);
    });
  });

  describe('resendVerification()', () => {
    it('reports that email delivery is unavailable without looking up an account or creating a token', async () => {
      const result = await authService.resendVerification('user@church.org');

      expect(result.message).toMatch(/email delivery is currently unavailable/i);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });
  });

  // ─── RESET PASSWORD ──────────────────────────────────────────
  describe('resetPassword()', () => {
    it('should throw BadRequestError for invalid token', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        authService.resetPassword('invalid-token', 'NewPassword1!'),
      ).rejects.toThrow(BadRequestError);
    });

    it('should throw BadRequestError for expired token', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001',
        resetTokenExpiry: new Date(Date.now() - 1000), // 1 second ago
      });

      await expect(
        authService.resetPassword('expired-token', 'NewPassword1!'),
      ).rejects.toThrow(BadRequestError);
    });


    it('should update password for valid token', async () => {
      const crypto = require('crypto');
      const token = 'valid-token';
      const hashedToken = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001',
        resetTokenExpiry: new Date(Date.now() + 3600000),
      });

      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      await authService.resetPassword(token, 'NewPassword1!');

      // Verify that the supplied token is hashed before lookup.
      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { resetToken: hashedToken },
        }),
      );

      // Verify the token is consumed atomically, preventing concurrent reuse.
      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'uuid-001', resetToken: hashedToken }),
          data: expect.objectContaining({
            resetToken: null,
            resetTokenExpiry: null,
            refreshTokenHash: null,
            tokenVersion: { increment: 1 },
            passwordHash: expect.any(String),
          }),
        }),
      );
    });

  });
  // ─── REFRESH TOKEN ROTATION ──────────────────────────────────
  describe('refreshTokens()', () => {
    it('rotates a valid refresh token with a conditional database update', async () => {
      const jwt = require('jsonwebtoken');
      const token = jwt.sign({ sub: 'uuid-001' }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
      const refreshTokenHash = await bcrypt.hash(token, 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001', email: 'user@church.org', role: 'MEMBER', isActive: true,
        refreshTokenHash, profile: { id: 'p-001', firstName: 'Test', lastName: 'User' },
      });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });

      const result = await authService.refreshTokens(token);

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'uuid-001', isActive: true, refreshTokenHash },
        data: { refreshTokenHash: expect.any(String) },
      }));
    });

    it('rejects a refresh token if another request already rotated it', async () => {
      const jwt = require('jsonwebtoken');
      const token = jwt.sign({ sub: 'uuid-001' }, process.env.JWT_REFRESH_SECRET, { expiresIn: '7d' });
      const refreshTokenHash = await bcrypt.hash(token, 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'uuid-001', email: 'user@church.org', role: 'MEMBER', isActive: true,
        refreshTokenHash, profile: { id: 'p-001', firstName: 'Test', lastName: 'User' },
      });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(authService.refreshTokens(token)).rejects.toThrow(AuthenticationError);
    });
  });

  // ─── PASSWORD CHANGE ─────────────────────────────────────────
  describe('changePassword()', () => {
    it('invalidates refresh and password-reset tokens after changing the password', async () => {
      const passwordHash = await bcrypt.hash('CurrentPassword1!', 4);
      prisma.user.findUnique.mockResolvedValue({ id: 'uuid-001', passwordHash });
      prisma.user.update.mockResolvedValue({});

      await authService.changePassword('uuid-001', 'CurrentPassword1!', 'NewPassword1!');

      expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'uuid-001' },
        data: expect.objectContaining({ passwordHash: expect.any(String), refreshTokenHash: null, resetToken: null, resetTokenExpiry: null, tokenVersion: { increment: 1 } }),
      }));
    });
  });

});
