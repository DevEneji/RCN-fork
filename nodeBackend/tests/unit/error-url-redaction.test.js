'use strict';

jest.mock('../../src/config/logger', () => ({ warn: jest.fn(), error: jest.fn() }));

const logger = require('../../src/config/logger');
const { errorHandler } = require('../../src/middleware/errorHandler');
const { BadRequestError } = require('../../src/errors/AppError');

describe('request URL redaction in error logs', () => {
  it('removes query strings before logging operational errors', () => {
    const req = { method: 'GET', originalUrl: '/api/v1/auth/verify-email?token=secret-value' };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    errorHandler(new BadRequestError('Invalid token'), req, res, jest.fn());
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', url: '/api/v1/auth/verify-email' }),
      'Invalid token',
    );
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secret-value');
  });
});
