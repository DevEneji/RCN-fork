'use strict';

const service = require('./departments.service');
const { success, created, paginated, noContent } = require('../../utils/response');

async function listDepartments(req, res, next) {
  try {
    const { departments, total, page, limit } = await service.listDepartments(req.query, { role: req.user.role, profileId: req.user.profile?.id });
    return paginated(res, { data: departments, total, page, limit });
  } catch (err) { next(err); }
}

async function getDepartment(req, res, next) {
  try {
    const dept = await service.getDepartmentById(req.params.id, { role: req.user.role, profileId: req.user.profile?.id });
    return success(res, { data: dept });
  } catch (err) { next(err); }
}

async function createDepartment(req, res, next) {
  try {
    const dept = await service.createDepartment(req.body);
    return created(res, { data: dept, message: 'Department created' });
  } catch (err) { next(err); }
}

async function updateDepartment(req, res, next) {
  try {
    const dept = await service.updateDepartment(req.params.id, req.body);
    return success(res, { data: dept, message: 'Department updated' });
  } catch (err) { next(err); }
}

async function deleteDepartment(req, res, next) {
  try {
    await service.deleteDepartment(req.params.id);
    return noContent(res);
  } catch (err) { next(err); }
}

async function assignMember(req, res, next) {
  try {
    const assignment = await service.assignMember(req.params.id, req.body.memberId, req.body.role, { role: req.user.role, profileId: req.user.profile?.id });
    return created(res, { data: assignment, message: 'Member assigned to department' });
  } catch (err) { next(err); }
}

async function removeMember(req, res, next) {
  try {
    await service.removeMember(req.params.id, req.params.memberId, { role: req.user.role, profileId: req.user.profile?.id });
    return noContent(res);
  } catch (err) { next(err); }
}

module.exports = {
  listDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  assignMember,
  removeMember,
};
