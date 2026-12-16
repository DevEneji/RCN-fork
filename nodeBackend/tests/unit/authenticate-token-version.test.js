'use strict';

jest.mock('../../src/config/database', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

const jwt = require('jsonwebtoken');
const { prisma } = require('../../src/config/database');
const env = require('../../src/config/env');
const { authenticate } = require('../../src/middleware/authenticate');

function makeRequest(token) {
  return { headers: { authorization: `Bearer ${token}` } };
}

describe('access token version revocation', () => {
  afterEach(() => jest.clearAllMocks());

  it('rejects an access token after its user token version has changed', async () => {
    const token = jwt.sign({ sub: 'user-1', tokenVersion: 2 }, env.JWT_SECRET, { expiresIn: '5m' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', role: 'MEMBER', isActive: true, tokenVersion: 3,
      profile: null,
    });
    const next = jest.fn();
    await authenticate(makeRequest(token), {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });

  it('accepts a current access token version', async () => {
    const token = jwt.sign({ sub: 'user-1', tokenVersion: 3 }, env.JWT_SECRET, { expiresIn: '5m' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'user@example.com', role: 'MEMBER', isActive: true, tokenVersion: 3,
      profile: null,
    });
    const next = jest.fn();
    await authenticate(makeRequest(token), {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});
