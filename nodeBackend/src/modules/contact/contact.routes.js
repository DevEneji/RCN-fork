'use strict';

const express = require('express');
const router = express.Router();
const controller = require('./contact.controller');
const { authenticate, optionalAuthenticate } = require('../../middleware/authenticate');
const { requireRole } = require('../../middleware/authorize');
const { validate } = require('../../middleware/validate');
const { contactLimiter } = require('../../middleware/rateLimiter');
const v = require('./contact.validation');

// ─── Prayer Requests ───────────────────────────────────────────────────────

// POST /api/v1/contact/prayer-requests  — public
router.post('/prayer-requests', contactLimiter, validate({ body: v.prayerRequestSchema }), controller.submitPrayerRequest);

// GET  /api/v1/contact/prayer-requests  — WORKER+ (internal follow-up)
router.get('/prayer-requests', authenticate, requireRole('WORKER'), validate({ query: v.prayerRequestQuerySchema }), controller.listPrayerRequests);

// PATCH /api/v1/contact/prayer-requests/:id/status — PASTOR+
router.patch('/prayer-requests/:id/status', authenticate, requireRole('PASTOR'), validate({ body: v.prayerStatusSchema }), controller.updatePrayerRequestStatus);

// ─── Testimonies ───────────────────────────────────────────────────────────

// POST /api/v1/contact/testimonies  — public
router.post('/testimonies', contactLimiter, validate({ body: v.testimonySchema }), controller.submitTestimony);

// GET  /api/v1/contact/testimonies   — public (approved & sharePublicly=true only)
router.get('/testimonies', validate({ query: v.testimonyQuerySchema }), controller.listTestimonies);

// ─── Contact Messages ─────────────────────────────────────────────────────

// POST /api/v1/contact/messages — public
router.post('/messages', contactLimiter, validate({ body: v.contactMessageSchema }), controller.submitContactMessage);

// GET  /api/v1/contact/messages — ADMIN+
router.get('/messages', authenticate, requireRole('ADMIN'), validate({ query: v.contactMessageQuerySchema }), controller.listContactMessages);

// PATCH /api/v1/contact/messages/:id/read — ADMIN+
router.patch('/messages/:id/read', authenticate, requireRole('ADMIN'), controller.markContactMessageRead);

// ─── Department Join Requests ──────────────────────────────────────────────

// POST /api/v1/contact/department-joins — public (attaches user if authenticated)
router.post('/department-joins', contactLimiter, optionalAuthenticate, validate({ body: v.departmentJoinSchema }), controller.submitDepartmentJoinRequest);

// GET  /api/v1/contact/department-joins — DEPARTMENT_HEAD+
router.get('/department-joins', authenticate, requireRole('DEPARTMENT_HEAD'), validate({ query: v.departmentJoinQuerySchema }), controller.listDepartmentJoinRequests);

// PATCH /api/v1/contact/department-joins/:id/status — DEPARTMENT_HEAD+
router.patch('/department-joins/:id/status', authenticate, requireRole('DEPARTMENT_HEAD'), validate({ body: v.departmentJoinStatusSchema }), controller.updateDepartmentJoinRequestStatus);

module.exports = router;
