'use strict';

const service = require('./users.service');
const { success, paginated } = require('../../utils/response');

async function listUsers(req, res, next) {
  try {
    const { users, total, page, limit } = await service.listUsers(req.query);
    return paginated(res, { data: users, total, page, limit });
  } catch (err) { next(err); }
}

async function getUser(req, res, next) {
  try {
    const user = await service.getUserById(req.params.id);
    return success(res, { data: user });
  } catch (err) { next(err); }
}

async function updateUserRole(req, res, next) {
  try {
    const user = await service.updateUserRole(req.params.id, req.body.role, req.user.id);
    return success(res, { data: user, message: 'User role updated successfully' });
  } catch (err) { next(err); }
}

async function updateUserStatus(req, res, next) {
  try {
    const user = await service.updateUserStatus(req.params.id, req.body.isActive, req.user.id, req.user.role);
    return success(res, { data: user, message: `User account ${req.body.isActive ? 'activated' : 'deactivated'}` });
  } catch (err) { next(err); }
}

module.exports = { listUsers, getUser, updateUserRole, updateUserStatus };

