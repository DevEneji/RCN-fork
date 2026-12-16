'use strict';

const service = require('./contact.service');
const { success, paginated } = require('../../utils/response');

async function submitPrayerRequest(req, res, next) {
  try {
    const record = await service.submitPrayerRequest(req.body);
    return success(res, { data: record, message: 'Prayer request submitted', status: 201 });
  } catch (err) {
    next(err);
  }
}

async function listPrayerRequests(req, res, next) {
  try {
    const { records, total, page, limit } = await service.listPrayerRequests({
      ...req.query,
      includeConfidential: ['PASTOR', 'ADMIN', 'SUPER_ADMIN'].includes(req.user?.role) ? 'true' : undefined,
    });
    return paginated(res, { data: records, total, page, limit });
  } catch (err) {
    next(err);
  }
}

async function updatePrayerRequestStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const record = await service.updatePrayerRequestStatus(id, status);
    return success(res, { data: record, message: 'Prayer request updated' });
  } catch (err) {
    next(err);
  }
}

async function submitTestimony(req, res, next) {
  try {
    const record = await service.submitTestimony(req.body);
    return success(res, { data: record, message: 'Testimony submitted successfully', status: 201 });
  } catch (err) {
    next(err);
  }
}

async function listTestimonies(req, res, next) {
  try {
    const { records, total, page, limit } = await service.listTestimonies(req.query);
    return paginated(res, { data: records, total, page, limit });
  } catch (err) {
    next(err);
  }
}

module.exports = { submitPrayerRequest, listPrayerRequests, updatePrayerRequestStatus, submitTestimony, listTestimonies, submitContactMessage, listContactMessages, markContactMessageRead, submitDepartmentJoinRequest, listDepartmentJoinRequests, updateDepartmentJoinRequestStatus };

// ─────────────────────────────────────────────
// CONTACT MESSAGES
// ─────────────────────────────────────────────

async function submitContactMessage(req, res, next) {
  try {
    const record = await service.submitContactMessage(req.body);
    return success(res, { data: record, message: 'Message sent successfully', status: 201 });
  } catch (err) {
    next(err);
  }
}

async function listContactMessages(req, res, next) {
  try {
    const { records, total, page, limit } = await service.listContactMessages(req.query);
    return paginated(res, { data: records, total, page, limit });
  } catch (err) {
    next(err);
  }
}

async function markContactMessageRead(req, res, next) {
  try {
    const record = await service.markContactMessageRead(req.params.id);
    return success(res, { data: record, message: 'Message marked as read' });
  } catch (err) {
    next(err);
  }
}

// ─────────────────────────────────────────────
// DEPARTMENT JOIN REQUESTS
// ─────────────────────────────────────────────

async function submitDepartmentJoinRequest(req, res, next) {
  try {
    const userId = req.user?.id || null;
    const record = await service.submitDepartmentJoinRequest(req.body, userId);
    return success(res, { data: record, message: 'Department join request submitted', status: 201 });
  } catch (err) {
    if (err.code === 'DUPLICATE_REQUEST' || err.statusCode === 409) {
      return res.status(409).json({ success: false, message: err.message, code: err.code });
    }
    next(err);
  }
}

async function listDepartmentJoinRequests(req, res, next) {
  try {
    const { records, total, page, limit } = await service.listDepartmentJoinRequests(req.query, { role: req.user.role, profileId: req.user.profile?.id });
    return paginated(res, { data: records, total, page, limit });
  } catch (err) {
    next(err);
  }
}

async function updateDepartmentJoinRequestStatus(req, res, next) {
  try {
    const { status } = req.body;
    const record = await service.updateDepartmentJoinRequestStatus(req.params.id, status, { role: req.user.role, profileId: req.user.profile?.id });
    return success(res, { data: record, message: 'Join request updated' });
  } catch (err) {
    next(err);
  }
}
