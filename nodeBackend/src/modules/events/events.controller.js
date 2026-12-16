'use strict';

const service = require('./events.service');
const { success, created, paginated, noContent } = require('../../utils/response');

async function listEvents(req, res, next) {
  try {
    const { events, total, page, limit } = await service.listEvents(req.query, req.user?.role);
    return paginated(res, { data: events, total, page, limit });
  } catch (err) { next(err); }
}

async function getEvent(req, res, next) {
  try {
    const event = await service.getEventById(req.params.id, req.user?.role);
    return success(res, { data: event });
  } catch (err) { next(err); }
}

async function createEvent(req, res, next) {
  try {
    const event = await service.createEvent(req.body, req.user.id);
    return created(res, { data: event, message: 'Event created' });
  } catch (err) { next(err); }
}

async function updateEvent(req, res, next) {
  try {
    const event = await service.updateEvent(req.params.id, req.body);
    return success(res, { data: event, message: 'Event updated' });
  } catch (err) { next(err); }
}

async function deleteEvent(req, res, next) {
  try {
    const strategy = req.query.strategy || 'archive';
    const result = await service.deleteOrArchiveEvent(req.params.id, strategy);
    if (!result) return noContent(res);
    return success(res, { data: result, message: 'Event archived' });
  } catch (err) { next(err); }
}

module.exports = { listEvents, getEvent, createEvent, updateEvent, deleteEvent };
