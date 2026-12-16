'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError, AuthorizationError } = require('../../errors/AppError');
const { getPagination, buildOrderBy } = require('../../utils/query');

const ROSTER_INCLUDE = {
  department: { select: { id: true, name: true } },
  assignments: true,
};

function isElevatedRole(role) {
  return ['PASTOR', 'ADMIN', 'SUPER_ADMIN'].includes(role);
}

async function assertRosterDepartmentAccess(departmentId, requester, tx = prisma) {
  if (!requester || isElevatedRole(requester.role)) return;
  if (requester.role !== 'DEPARTMENT_HEAD' || !requester.profileId || !departmentId) {
    throw new AuthorizationError('A department head can manage only their assigned department');
  }
  const department = await tx.department.findUnique({ where: { id: departmentId }, select: { headId: true } });
  if (!department) throw new NotFoundError('Department');
  if (department.headId !== requester.profileId) {
    throw new AuthorizationError('You can only manage rosters for your assigned department');
  }
}

async function listRosters(query, requester) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['serviceDate', 'createdAt', 'title'], 'serviceDate', 'asc');

  const where = {};
  if (query.departmentId) where.departmentId = query.departmentId;
  if (requester?.role === 'DEPARTMENT_HEAD') {
    if (!requester.profileId) throw new AuthorizationError('Department-head profile is not configured');
    where.department = { headId: requester.profileId };
  }
  if (query.from || query.to) {
    where.serviceDate = {};
    if (query.from) where.serviceDate.gte = new Date(query.from);
    if (query.to) where.serviceDate.lte = new Date(query.to);
  }

  const [rosters, total] = await Promise.all([
    prisma.serviceRoster.findMany({ where, skip, take: limit, orderBy, include: ROSTER_INCLUDE }),
    prisma.serviceRoster.count({ where }),
  ]);

  return { rosters, total, page, limit };
}

async function getRosterById(id, requester) {
  const roster = await prisma.serviceRoster.findUnique({
    where: { id },
    include: ROSTER_INCLUDE,
  });
  if (!roster) throw new NotFoundError('Service Roster');
  await assertRosterDepartmentAccess(roster.departmentId, requester);
  return roster;
}

async function createRoster(data, createdById, requester) {
  await assertRosterDepartmentAccess(data.departmentId, requester);
  const { assignments = [], ...rosterData } = data;
  return prisma.serviceRoster.create({
    data: {
      ...rosterData,
      createdById,
      assignments: { create: assignments },
    },
    include: ROSTER_INCLUDE,
  });
}

async function updateRoster(id, data, requester) {
  const roster = await prisma.serviceRoster.findUnique({ where: { id } });
  if (!roster) throw new NotFoundError('Service Roster');
  await assertRosterDepartmentAccess(roster.departmentId, requester);
  if (Object.prototype.hasOwnProperty.call(data, 'departmentId')) {
    await assertRosterDepartmentAccess(data.departmentId, requester);
  }
  const { assignments, ...rosterData } = data;

  return prisma.$transaction(async (tx) => {
    if (assignments) {
      await tx.rosterAssignment.deleteMany({ where: { rosterId: id } });
      await tx.rosterAssignment.createMany({ data: assignments.map((a) => ({ ...a, rosterId: id })) });
    }
    return tx.serviceRoster.update({ where: { id }, data: rosterData, include: ROSTER_INCLUDE });
  });
}

async function deleteRoster(id) {
  const roster = await prisma.serviceRoster.findUnique({ where: { id } });
  if (!roster) throw new NotFoundError('Service Roster');
  await prisma.serviceRoster.delete({ where: { id } });
  return { success: true };
}

module.exports = { listRosters, getRosterById, createRoster, updateRoster, deleteRoster };
