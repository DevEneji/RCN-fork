'use strict';

const service = require('./announcements.service');
const { success, created, paginated, noContent } = require('../../utils/response');

async function listAnnouncements(req, res, next) {
  try {
    const { announcements, total, page, limit } = await service.listAnnouncements(req.query, req.user?.role);
    return paginated(res, { data: announcements, total, page, limit });
  } catch (err) { next(err); }
}

async function getAnnouncement(req, res, next) {
  try {
    const a = await service.getAnnouncementById(req.params.id, req.user?.role);
    return success(res, { data: a });
  } catch (err) { next(err); }
}

async function createAnnouncement(req, res, next) {
  try {
    const a = await service.createAnnouncement(req.body, req.user.id);
    return created(res, { data: a, message: 'Announcement created' });
  } catch (err) { next(err); }
}

async function updateAnnouncement(req, res, next) {
  try {
    const a = await service.updateAnnouncement(req.params.id, req.body);
    return success(res, { data: a, message: 'Announcement updated' });
  } catch (err) { next(err); }
}

async function deleteAnnouncement(req, res, next) {
  try {
    await service.deleteAnnouncement(req.params.id);
    return noContent(res);
  } catch (err) { next(err); }
}

module.exports = { listAnnouncements, getAnnouncement, createAnnouncement, updateAnnouncement, deleteAnnouncement };
