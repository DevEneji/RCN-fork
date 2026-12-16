'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError, AuthorizationError } = require('../../errors/AppError');

/**
 * Get a profile by ID.
 */
async function getProfileById(profileId) {
  const profile = await prisma.profile.findUnique({
    where: { id: profileId },
    include: { user: { select: { email: true, role: true, isActive: true } } },
  });
  if (!profile) throw new NotFoundError('Profile');
  return profile;
}

/**
 * Get the current authenticated user's profile.
 */
async function getMyProfile(userId) {
  let profile = await prisma.profile.findUnique({
    where: { userId },
    include: {
      user: { select: { email: true, role: true, isEmailVerified: true, lastLoginAt: true } },
      member: { select: { id: true, memberNumber: true, status: true, joinedDate: true } },
    },
  });

  if (!profile) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundError('User');
    profile = await prisma.profile.create({
      data: {
        userId,
        firstName: user.email.split('@')[0],
        lastName: '',
      },
      include: {
        user: { select: { email: true, role: true, isEmailVerified: true, lastLoginAt: true } },
        member: { select: { id: true, memberNumber: true, status: true, joinedDate: true } },
      },
    });
  }

  return profile;
}

/**
 * Update a profile — only permitted fields.
 * Non-admins can only update their own profile.
 */
async function updateProfile(requesterId, requesterRole, profileId, updates) {
  let profile;
  if (profileId) {
    profile = await prisma.profile.findUnique({ where: { id: profileId } });
    if (!profile) throw new NotFoundError('Profile');
  } else {
    profile = await prisma.profile.findUnique({ where: { userId: requesterId } });
  }
  if (!profile) throw new NotFoundError('Profile');

  const isOwner = profile.userId === requesterId;
  const isAdmin = ['ADMIN', 'SUPER_ADMIN'].includes(requesterRole);

  if (!isOwner && !isAdmin) {
    throw new AuthorizationError('You can only update your own profile');
  }

  const updated = await prisma.profile.update({
    where: { id: profile.id },
    data: updates,
    include: { user: { select: { email: true, role: true } } },
  });

  return updated;
}

/**
 * Update the avatar URL for a profile (by userId or profileId).
 */
async function updateAvatar(userIdOrProfileId, avatarUrl) {
  let profile = await prisma.profile.findUnique({ where: { id: userIdOrProfileId } });
  if (!profile) {
    profile = await prisma.profile.findUnique({ where: { userId: userIdOrProfileId } });
  }
  if (!profile) {
    profile = await prisma.profile.create({
      data: {
        userId: userIdOrProfileId,
        firstName: 'User',
        lastName: '',
        avatarUrl,
      },
    });
    return profile;
  }

  return prisma.profile.update({
    where: { id: profile.id },
    data: { avatarUrl },
  });
}

module.exports = { getProfileById, getMyProfile, updateProfile, updateAvatar };
