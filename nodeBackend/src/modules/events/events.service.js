'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError } = require('../../errors/AppError');

const PRIVILEGED_CONTENT_ROLES = ['ADMIN', 'SUPER_ADMIN', 'PASTOR'];
const { getPagination, buildSearchFilter, buildOrderBy } = require('../../utils/query');

function formatEvent(event) {
  if (!event) return event;
  return {
    ...event,
    category: event.category || (event.title.toLowerCase().includes('conference') ? 'Conference' : 'Service'),
  };
}

async function listEvents(query, userRole) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['startDate', 'createdAt', 'title'], 'startDate', 'asc');

  const where = {};

  // Non-admin users only see published events
  if (!['ADMIN', 'SUPER_ADMIN', 'PASTOR'].includes(userRole)) {
    where.status = 'PUBLISHED';
  } else if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    Object.assign(where, buildSearchFilter(query.search, ['title', 'description', 'location']));
  }
  if (query.from) where.startDate = { ...(where.startDate || {}), gte: new Date(query.from) };
  if (query.to) where.startDate = { ...(where.startDate || {}), lte: new Date(query.to) };

  const [events, total] = await Promise.all([
    prisma.event.findMany({ where, skip, take: limit, orderBy }),
    prisma.event.count({ where }),
  ]);

  return { events: events.map(formatEvent), total, page, limit };
}

async function getEventById(id, userRole) {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event || (!PRIVILEGED_CONTENT_ROLES.includes(userRole) && event.status !== 'PUBLISHED')) {
    throw new NotFoundError('Event');
  }
  return formatEvent(event);
}

async function createEvent(data, createdById) {
  const { category: _category, ...eventData } = data;
  const created = await prisma.event.create({ data: { ...eventData, createdById } });
  return formatEvent(created);
}

async function updateEvent(id, data) {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) throw new NotFoundError('Event');
  const { category: _category, ...eventData } = data;
  const updated = await prisma.event.update({ where: { id }, data: eventData });
  return formatEvent(updated);
}

async function deleteOrArchiveEvent(id, strategy = 'archive') {
  const event = await prisma.event.findUnique({ where: { id } });
  if (!event) throw new NotFoundError('Event');

  if (strategy === 'delete') {
    await prisma.event.delete({ where: { id } });
    return null;
  }
  const updated = await prisma.event.update({ where: { id }, data: { status: 'ARCHIVED' } });
  return formatEvent(updated);
}

module.exports = { listEvents, getEventById, createEvent, updateEvent, deleteOrArchiveEvent };
