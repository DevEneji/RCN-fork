'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError } = require('../../errors/AppError');

const PRIVILEGED_CONTENT_ROLES = ['ADMIN', 'SUPER_ADMIN', 'PASTOR'];
const { getPagination, buildSearchFilter, buildOrderBy } = require('../../utils/query');

function formatAnnouncement(a) {
  if (!a) return a;
  return {
    ...a,
    content: a.body,
    priority: a.priority || 'MEDIUM',
    category: a.category || 'General',
  };
}

async function listAnnouncements(query, userRole) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['publishedAt', 'createdAt', 'title'], 'publishedAt', 'desc');

  const where = {};
  const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'PASTOR'].includes(userRole);

  if (!isAdmin) {
    where.status = 'PUBLISHED';
    where.OR = [{ expiresAt: null }, { expiresAt: { gte: new Date() } }];
  } else if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    const searchFilter = buildSearchFilter(query.search, ['title', 'body']);
    where.AND = [searchFilter];
  }

  const [announcements, total] = await Promise.all([
    prisma.announcement.findMany({ where, skip, take: limit, orderBy }),
    prisma.announcement.count({ where }),
  ]);

  return { announcements: announcements.map(formatAnnouncement), total, page, limit };
}

async function getAnnouncementById(id, userRole) {
  const a = await prisma.announcement.findUnique({ where: { id } });
  const canViewUnpublished = PRIVILEGED_CONTENT_ROLES.includes(userRole);
  const isExpired = a?.expiresAt && a.expiresAt < new Date();
  if (!a || (!canViewUnpublished && (a.status !== 'PUBLISHED' || isExpired))) {
    throw new NotFoundError('Announcement');
  }
  return formatAnnouncement(a);
}

async function createAnnouncement(data, createdById) {
  const payload = { ...data };
  payload.body = payload.body || payload.content;
  delete payload.content;
  delete payload.priority;
  delete payload.category;
  delete payload.audience;
  delete payload.departmentId;

  const publishedAt = payload.status === 'PUBLISHED' ? (payload.publishedAt || new Date()) : payload.publishedAt;
  const created = await prisma.announcement.create({ data: { ...payload, createdById, publishedAt } });
  return formatAnnouncement(created);
}

async function updateAnnouncement(id, data) {
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) throw new NotFoundError('Announcement');

  const payload = { ...data };
  if (payload.content && !payload.body) payload.body = payload.content;
  delete payload.content;
  delete payload.priority;
  delete payload.category;
  delete payload.audience;
  delete payload.departmentId;

  const publishedAt =
    payload.status === 'PUBLISHED' && !a.publishedAt && !payload.publishedAt
      ? new Date()
      : payload.publishedAt;

  const updated = await prisma.announcement.update({ where: { id }, data: { ...payload, publishedAt } });
  return formatAnnouncement(updated);
}

async function deleteAnnouncement(id) {
  const a = await prisma.announcement.findUnique({ where: { id } });
  if (!a) throw new NotFoundError('Announcement');

  await prisma.announcement.delete({ where: { id } });
  return { success: true };
}

module.exports = { listAnnouncements, getAnnouncementById, createAnnouncement, updateAnnouncement, deleteAnnouncement };
