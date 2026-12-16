'use strict';

const express = require('express');
const router = express.Router();
const c = require('./donations.controller');
const { validate } = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const { requireRole } = require('../../middleware/authorize');
const v = require('./donations.validation');

// Financial donation records are restricted to pastors.
router.get('/', authenticate, requireRole('PASTOR'), validate({ query: v.donationQuerySchema }), c.listDonations);
router.get('/:id', authenticate, requireRole('PASTOR'), c.getDonation);

module.exports = router;
