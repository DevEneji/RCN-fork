'use strict';

jest.mock('../../src/modules/contact/contact.service', () => ({ listPrayerRequests: jest.fn().mockResolvedValue({ records: [], total: 0, page: 1, limit: 20 }) }));

const service = require('../../src/modules/contact/contact.service');
const controller = require('../../src/modules/contact/contact.controller');

function response() {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  return res;
}

describe('confidential prayer request visibility', () => {
  afterEach(() => jest.clearAllMocks());

  it('does not request confidential records for a worker', async () => {
    await controller.listPrayerRequests({ query: {}, user: { role: 'WORKER' } }, response(), jest.fn());
    expect(service.listPrayerRequests).toHaveBeenCalledWith(expect.objectContaining({ includeConfidential: undefined }));
  });

  it('allows pastoral and administrative roles to request confidential records', async () => {
    for (const role of ['PASTOR', 'ADMIN', 'SUPER_ADMIN']) {
      await controller.listPrayerRequests({ query: {}, user: { role } }, response(), jest.fn());
    }
    expect(service.listPrayerRequests).toHaveBeenNthCalledWith(1, expect.objectContaining({ includeConfidential: 'true' }));
    expect(service.listPrayerRequests).toHaveBeenNthCalledWith(2, expect.objectContaining({ includeConfidential: 'true' }));
    expect(service.listPrayerRequests).toHaveBeenNthCalledWith(3, expect.objectContaining({ includeConfidential: 'true' }));
  });
});
