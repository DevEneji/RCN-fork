'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError, BadRequestError, AuthorizationError } = require('../../errors/AppError');
const { getPagination, buildOrderBy } = require('../../utils/query');

const USER_SELECT = {
  id: true,
  email: true,
  role: true,
  isActive: true,
  isEmailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  profile: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      gender: true,
      avatarUrl: true,
    },
  },
};

async function listUsers(query) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['createdAt', 'email', 'role']);

  const where = {};
  if (query.role) where.role = query.role;
  if (query.search) {
    where.OR = [
      { email: { contains: query.search, mode: 'insensitive' } },
      {
        profile: {
          OR: [
            { firstName: { contains: query.search, mode: 'insensitive' } },
            { lastName: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, skip, take: limit, orderBy, select: USER_SELECT }),
    prisma.user.count({ where }),
  ]);

  return { users, total, page, limit };
}

async function getUserById(id) {
  const user = await prisma.user.findUnique({ where: { id }, select: USER_SELECT });
  if (!user) throw new NotFoundError('User');
  return user;
}

async function updateUserRole(userId, newRole, requesterId) {
  if (userId === requesterId) {
    throw new BadRequestError('You cannot modify your own role');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User');

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role: newRole },
    select: USER_SELECT,
  });

  return updated;
}

async function updateUserStatus(userId, isActive, requesterId, requesterRole) {
  if (userId === requesterId && !isActive) {
    throw new BadRequestError('You cannot deactivate your own account');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User');
  if (requesterRole !== 'SUPER_ADMIN') {
    const hierarchy = ['MEMBER', 'WORKER', 'DEPARTMENT_HEAD', 'PASTOR', 'ADMIN', 'SUPER_ADMIN'];
    if (hierarchy.indexOf(requesterRole) <= hierarchy.indexOf(user.role)) {
      throw new AuthorizationError('You cannot change the status of an account with equal or higher privileges');
    }
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { isActive, ...(isActive ? {} : { refreshTokenHash: null, tokenVersion: { increment: 1 } }) },
    select: USER_SELECT,
  });

  return updated;
}

module.exports = { listUsers, getUserById, updateUserRole, updateUserStatus };

