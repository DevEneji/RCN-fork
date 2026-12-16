'use strict';

jest.mock('../../src/config/database', () => ({
  prisma: { user: { findUnique: jest.fn(), update: jest.fn() } },
}));

const { prisma } = require('../../src/config/database');
const users = require('../../src/modules/users/users.service');

describe('user status privilege boundaries', () => {
  afterEach(() => jest.clearAllMocks());

  it('prevents an administrator from deactivating another administrator', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'admin-2', role: 'ADMIN' });
    await expect(users.updateUserStatus('admin-2', false, 'admin-1', 'ADMIN'))
      .rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('allows an administrator to deactivate a lower-privilege account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'member-1', role: 'MEMBER' });
    prisma.user.update.mockResolvedValue({ id: 'member-1', isActive: false });
    await expect(users.updateUserStatus('member-1', false, 'admin-1', 'ADMIN'))
      .resolves.toMatchObject({ isActive: false });
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { isActive: false, refreshTokenHash: null, tokenVersion: { increment: 1 } },
    }));
  });

  it('allows SUPER_ADMIN to manage an administrator account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN' });
    prisma.user.update.mockResolvedValue({ id: 'admin-1', isActive: false });
    await expect(users.updateUserStatus('admin-1', false, 'super-1', 'SUPER_ADMIN'))
      .resolves.toMatchObject({ isActive: false });
  });
});
