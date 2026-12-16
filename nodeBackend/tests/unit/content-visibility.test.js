'use strict';

jest.mock('../../src/config/database', () => ({
  prisma: {
    event: { findUnique: jest.fn() },
    announcement: { findUnique: jest.fn() },
    sermon: { findUnique: jest.fn() },
  },
}));

jest.mock('../../src/services/pythonClient', () => ({ get: jest.fn() }));
jest.mock('../../src/config/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));

const { prisma } = require('../../src/config/database');
const events = require('../../src/modules/events/events.service');
const announcements = require('../../src/modules/announcements/announcements.service');
const sermons = require('../../src/modules/sermons/sermons.service');

describe('public content visibility', () => {
  afterEach(() => jest.clearAllMocks());

  it('hides unpublished events from public detail requests', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'e1', title: 'Draft', status: 'DRAFT' });
    await expect(events.getEventById('e1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('allows pastors to retrieve unpublished events', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'e1', title: 'Draft', status: 'DRAFT' });
    await expect(events.getEventById('e1', 'PASTOR')).resolves.toMatchObject({ status: 'DRAFT' });
  });

  it('hides expired announcements from public detail requests', async () => {
    prisma.announcement.findUnique.mockResolvedValue({ id: 'a1', title: 'Old', body: 'text', status: 'PUBLISHED', expiresAt: new Date(Date.now() - 1000) });
    await expect(announcements.getAnnouncementById('a1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('hides unpublished sermons from public detail requests', async () => {
    prisma.sermon.findUnique.mockResolvedValue({ id: 's1', title: 'Draft', status: 'DRAFT' });
    await expect(sermons.getSermonById('s1')).rejects.toMatchObject({ statusCode: 404 });
  });
});
