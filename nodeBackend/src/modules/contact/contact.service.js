'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError, AuthorizationError, ConflictError } = require('../../errors/AppError');

async function submitPrayerRequest(data) {
  return prisma.prayerRequest.create({
    data: {
      name: data.name,
      email: data.email || null,
      phone: data.phone || null,
      category: data.category || null,
      request: data.request,
      isConfidential: Boolean(data.isConfidential),
      status: 'PENDING',
    },
  });
}

async function listPrayerRequests(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where = {};
  if (query.status) where.status = query.status;
  // Hide confidential requests from non-admin consumers
  if (!query.includeConfidential) where.isConfidential = false;

  const [records, total] = await Promise.all([
    prisma.prayerRequest.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.prayerRequest.count({ where }),
  ]);

  return { records, total, page, limit };
}

async function updatePrayerRequestStatus(id, status) {
  return prisma.prayerRequest.update({ where: { id }, data: { status } });
}

async function submitTestimony(data) {
  return prisma.testimony.create({
    data: {
      name: data.name,
      email: data.email || null,
      category: data.category || null,
      testimony: data.testimony,
      sharePublicly: data.sharePublicly !== false,
      isApproved: false,
    },
  });
}

async function listTestimonies(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const where = { isApproved: true, sharePublicly: true };

  const [records, total] = await Promise.all([
    prisma.testimony.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.testimony.count({ where }),
  ]);

  return { records, total, page, limit };
}

module.exports = { submitPrayerRequest, listPrayerRequests, updatePrayerRequestStatus, submitTestimony, listTestimonies, submitContactMessage, listContactMessages, markContactMessageRead, submitDepartmentJoinRequest, listDepartmentJoinRequests, updateDepartmentJoinRequestStatus };

// ─────────────────────────────────────────────
// CONTACT MESSAGES
// ─────────────────────────────────────────────

async function submitContactMessage(data) {
  return prisma.contactMessage.create({
    data: {
      name: data.name,
      email: data.email,
      subject: data.subject,
      message: data.message,
    },
  });
}

async function listContactMessages(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where = {};
  if (query.unread === 'true') where.isRead = false;

  const [records, total] = await Promise.all([
    prisma.contactMessage.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.contactMessage.count({ where }),
  ]);

  return { records, total, page, limit };
}

async function markContactMessageRead(id) {
  return prisma.contactMessage.update({ where: { id }, data: { isRead: true } });
}

// ─────────────────────────────────────────────
// DEPARTMENT JOIN REQUESTS
// ─────────────────────────────────────────────

async function submitDepartmentJoinRequest(data, userId = null) {
  const department = await prisma.department.findUnique({ where: { id: data.departmentId }, select: { id: true, name: true, isActive: true } });
  if (!department || !department.isActive) throw new NotFoundError('Active department');
  const existing = await prisma.departmentJoinRequest.findUnique({
    where: { email_departmentId: { email: data.email, departmentId: data.departmentId } },
  });
  if (existing) {
    const err = new Error('You have already requested to join this department');
    err.statusCode = 409;
    err.code = 'DUPLICATE_REQUEST';
    throw err;
  }

  try {
    return await prisma.departmentJoinRequest.create({
      data: {
        userId: userId || null,
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        departmentId: data.departmentId,
        departmentName: department.name,
        reason: data.reason || null,
        status: 'PENDING',
      },
    });
  } catch (err) {
    if (err.code === 'P2002') throw new ConflictError('You have already requested to join this department');
    throw err;
  }
}

async function listDepartmentJoinRequests(query = {}, requester) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where = {};
  if (query.status) where.status = query.status;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (requester?.role === 'DEPARTMENT_HEAD') {
    if (!requester.profileId) throw new AuthorizationError('Department-head profile is not configured');
    const departments = await prisma.department.findMany({
      where: { headId: requester.profileId },
      select: { id: true },
    });
    const departmentIds = departments.map((department) => department.id);
    if (query.departmentId && !departmentIds.includes(query.departmentId)) {
      throw new AuthorizationError('You can only view requests for your assigned department');
    }
    where.departmentId = { in: departmentIds };
  }

  const [records, total] = await Promise.all([
    prisma.departmentJoinRequest.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.departmentJoinRequest.count({ where }),
  ]);

  return { records, total, page, limit };
}

async function updateDepartmentJoinRequestStatus(id, status, requester) {
  const request = await prisma.departmentJoinRequest.findUnique({ where: { id } });
  if (!request) throw new NotFoundError('Department join request');
  if (requester?.role === 'DEPARTMENT_HEAD') {
    const department = await prisma.department.findUnique({
      where: { id: request.departmentId },
      select: { headId: true },
    });
    if (!requester.profileId || department?.headId !== requester.profileId) {
      throw new AuthorizationError('You can only update requests for your assigned department');
    }
  }
  return prisma.departmentJoinRequest.update({ where: { id }, data: { status } });
}
