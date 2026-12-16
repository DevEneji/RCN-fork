'use strict';

const express = require('express');
const router = express.Router();
const c = require('./sermons.controller');
const { validate } = require('../../middleware/validate');
const { authenticate } = require('../../middleware/authenticate');
const { optionalAuthenticate } = require('../../middleware/authenticate');
const { requireRole } = require('../../middleware/authorize');
const v = require('./sermons.validation');

// GET  /api/v1/sermons
router.get('/', optionalAuthenticate, validate({ query: v.sermonQuerySchema }), c.listSermons);

// POST /api/v1/sermons
router.post('/', authenticate, requireRole('PASTOR'), validate({ body: v.createSermonSchema }), c.createSermon);

// GET  /api/v1/sermons/:id
router.get('/:id', optionalAuthenticate, c.getSermon);

// PATCH /api/v1/sermons/:id
router.patch('/:id', authenticate, requireRole('PASTOR'), validate({ body: v.updateSermonSchema }), c.updateSermon);

// DELETE /api/v1/sermons/:id
router.delete('/:id', authenticate, requireRole('ADMIN'), c.deleteSermon);

// Automatic speech-to-text is not implemented in the current project scope.
router.post('/:id/transcription-jobs', authenticate, requireRole('ADMIN'), validate({ body: v.transcriptionJobSchema }), c.requestTranscription);

// Import transcript text or captions supplied by an administrator.
router.put('/:id/transcript', authenticate, requireRole('ADMIN'), validate({ body: v.transcriptImportSchema }), c.importTranscript);

// GET  /api/v1/sermons/:id/transcript
router.get('/:id/transcript', authenticate, c.getTranscript);

module.exports = router;
