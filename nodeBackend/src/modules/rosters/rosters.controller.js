'use strict';

const service = require('./rosters.service');
const { success, created, paginated, noContent } = require('../../utils/response');

async function listRosters(req, res, next) {
  try {
    const { rosters, total, page, limit } = await service.listRosters(req.query, { role: req.user.role, profileId: req.user.profile?.id });
    return paginated(res, { data: rosters, total, page, limit });
  } catch (err) { next(err); }
}

async function getRoster(req, res, next) {
  try {
    const roster = await service.getRosterById(req.params.id, { role: req.user.role, profileId: req.user.profile?.id });
    return success(res, { data: roster });
  } catch (err) { next(err); }
}

async function createRoster(req, res, next) {
  try {
    const roster = await service.createRoster(req.body, req.user.id, { role: req.user.role, profileId: req.user.profile?.id });
    return created(res, { data: roster, message: 'Service roster created' });
  } catch (err) { next(err); }
}

async function updateRoster(req, res, next) {
  try {
    const roster = await service.updateRoster(req.params.id, req.body, { role: req.user.role, profileId: req.user.profile?.id });
    return success(res, { data: roster, message: 'Service roster updated' });
  } catch (err) { next(err); }
}

async function deleteRoster(req, res, next) {
  try {
    await service.deleteRoster(req.params.id);
    return noContent(res);
  } catch (err) { next(err); }
}

module.exports = { listRosters, getRoster, createRoster, updateRoster, deleteRoster };
