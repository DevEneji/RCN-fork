'use strict';

const service = require('./donations.service');
const { success, paginated } = require('../../utils/response');

async function listDonations(req, res, next) {
  try {
    const { donations, total, page, limit } = await service.listDonations(req.query);
    return paginated(res, { data: donations, total, page, limit });
  } catch (err) { next(err); }
}

async function getDonation(req, res, next) {
  try {
    const donation = await service.getDonationById(req.params.id);
    return success(res, { data: donation });
  } catch (err) { next(err); }
}

module.exports = { listDonations, getDonation };
