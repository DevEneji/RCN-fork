'use strict';

jest.mock('../../src/config/database', () => ({
  prisma: {
    department: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    member: { findUnique: jest.fn() },
    departmentMember: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    serviceRoster: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    rosterAssignment: { deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const { prisma } = require('../../src/config/database');
const departments = require('../../src/modules/departments/departments.service');
const rosters = require('../../src/modules/rosters/rosters.service');

describe('department-scoped permissions', () => {
  afterEach(() => jest.clearAllMocks());

  it('prevents a department head from assigning a member to another department', async () => {
    prisma.department.findUnique.mockResolvedValue({ id: 'd1', headId: 'profile-2' });
    await expect(departments.assignMember('d1', 'member-1', 'MEMBER', {
      role: 'DEPARTMENT_HEAD', profileId: 'profile-1',
    })).rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.member.findUnique).not.toHaveBeenCalled();
  });

  it('allows the assigned department head to assign a member', async () => {
    prisma.department.findUnique.mockResolvedValue({ id: 'd1', headId: 'profile-1' });
    prisma.member.findUnique.mockResolvedValue({ id: 'member-1' });
    prisma.departmentMember.findUnique.mockResolvedValue(null);
    prisma.departmentMember.create.mockResolvedValue({ id: 'assignment-1' });
    await expect(departments.assignMember('d1', 'member-1', 'MEMBER', {
      role: 'DEPARTMENT_HEAD', profileId: 'profile-1',
    })).resolves.toMatchObject({ id: 'assignment-1' });
  });

  it('prevents a department head from retrieving another department and its member details', async () => {
    prisma.department.findUnique.mockResolvedValue({ id: 'd2', headId: 'profile-2' });
    await expect(departments.getDepartmentById('d2', { role: 'DEPARTMENT_HEAD', profileId: 'profile-1' }))
      .rejects.toMatchObject({ statusCode: 403 });
  });

  it('filters department listings to the department head assignment', async () => {
    prisma.department.findMany.mockResolvedValue([]);
    prisma.department.count.mockResolvedValue(0);
    await departments.listDepartments({}, { role: 'DEPARTMENT_HEAD', profileId: 'profile-1' });
    expect(prisma.department.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { headId: 'profile-1' },
    }));
  });

  it('requires a department assignment for department-head roster creation', async () => {
    await expect(rosters.createRoster({ title: 'Sunday', serviceDate: new Date() }, 'user-1', {
      role: 'DEPARTMENT_HEAD', profileId: 'profile-1',
    })).rejects.toMatchObject({ statusCode: 403 });
  });
});
