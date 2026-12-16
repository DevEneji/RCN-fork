'use strict';

const { prisma } = require('../../config/database');
const { NotFoundError, ExternalServiceError } = require('../../errors/AppError');

const PRIVILEGED_CONTENT_ROLES = ['ADMIN', 'SUPER_ADMIN', 'PASTOR'];
const { getPagination, buildSearchFilter, buildOrderBy } = require('../../utils/query');
const pythonClient = require('../../services/pythonClient');
const logger = require('../../config/logger');

function formatSermon(sermon) {
  if (!sermon) return sermon;
  return {
    ...sermon,
    speaker: sermon.preacher,
    preachedAt: sermon.sermonDate,
    duration: sermon.duration || 3600,
    tags: Array.isArray(sermon.tags) ? sermon.tags : (sermon.series ? [sermon.series] : []),
    hasTranscript: sermon.transcriptionStatus === 'COMPLETED' || Boolean(sermon.transcriptUrl),
  };
}

async function listSermons(query, userRole) {
  const { page, limit, skip } = getPagination(query);
  const orderBy = buildOrderBy(query.sort, ['sermonDate', 'createdAt', 'title'], 'sermonDate', 'desc');

  const where = {};
  if (!['ADMIN', 'SUPER_ADMIN', 'PASTOR'].includes(userRole)) {
    where.status = 'PUBLISHED';
  } else if (query.status) {
    where.status = query.status;
  }
  if (query.series) where.series = { contains: query.series, mode: 'insensitive' };
  if (query.preacher) where.preacher = { contains: query.preacher, mode: 'insensitive' };
  if (query.search) {
    Object.assign(where, buildSearchFilter(query.search, ['title', 'description', 'preacher', 'series']));
  }

  const [sermons, total] = await Promise.all([
    prisma.sermon.findMany({ where, skip, take: limit, orderBy }),
    prisma.sermon.count({ where }),
  ]);

  return { sermons: sermons.map(formatSermon), total, page, limit };
}

async function getSermonById(id, userRole) {
  const sermon = await prisma.sermon.findUnique({ where: { id } });
  if (!sermon || (!PRIVILEGED_CONTENT_ROLES.includes(userRole) && sermon.status !== 'PUBLISHED')) {
    throw new NotFoundError('Sermon');
  }
  return formatSermon(sermon);
}

async function createSermon(data, createdById) {
  const payload = { ...data };
  if (payload.speaker && !payload.preacher) payload.preacher = payload.speaker;
  delete payload.speaker;
  if (payload.preachedAt && !payload.sermonDate) payload.sermonDate = new Date(payload.preachedAt);
  delete payload.preachedAt;
  delete payload.duration;
  delete payload.tags;

  if (!payload.sermonDate) payload.sermonDate = new Date();

  const created = await prisma.sermon.create({ data: { ...payload, createdById } });
  return formatSermon(created);
}

async function updateSermon(id, data) {
  const sermon = await prisma.sermon.findUnique({ where: { id } });
  if (!sermon) throw new NotFoundError('Sermon');

  const payload = { ...data };
  if (payload.speaker && !payload.preacher) payload.preacher = payload.speaker;
  delete payload.speaker;
  if (payload.preachedAt && !payload.sermonDate) payload.sermonDate = new Date(payload.preachedAt);
  delete payload.preachedAt;
  delete payload.duration;
  delete payload.tags;

  const updated = await prisma.sermon.update({ where: { id }, data: payload });
  return formatSermon(updated);
}

async function deleteSermon(id) {
  const sermon = await prisma.sermon.findUnique({ where: { id } });
  if (!sermon) throw new NotFoundError('Sermon');

  await prisma.sermon.delete({ where: { id } });
  return { success: true };
}

/**
 * Import admin-provided transcript text or captions into the Django service.
 * The specialist service does not perform speech-to-text transcription.
 */
async function importTranscript(sermonId, payload = {}) {
  const sermon = await prisma.sermon.findUnique({ where: { id: sermonId } });
  if (!sermon) throw new NotFoundError('Sermon');

  const requestBody = {
    format: payload.format || 'text',
    content: payload.content,
    language: payload.language || 'en',
    source: payload.source || 'manual',
    ...(payload.youtubeVideoId ? { youtube_video_id: payload.youtubeVideoId } : {}),
  };

  let transcript;
  try {
    const response = await pythonClient.put(
      `/internal/v1/sermons/${encodeURIComponent(sermonId)}/transcript`,
      requestBody,
    );
    transcript = response.data?.data;
    if (!transcript) throw new Error('Django service returned an unexpected transcript response.');
  } catch (err) {
    logger.error({ err, sermonId }, 'Failed to import sermon transcript into Python service');
    if (err.response?.status === 400) {
      const { ValidationError } = require('../../errors/AppError');
      throw new ValidationError('Transcript content failed validation.', err.response.data?.error?.details || []);
    }
    throw new ExternalServiceError(
      'Transcript service is currently unavailable. Please try again later.',
      'PythonTranscriptService',
    );
  }

  const updated = await prisma.sermon.update({
    where: { id: sermonId },
    data: { transcriptionStatus: 'COMPLETED' },
  });

  logger.info({ sermonId, wordCount: transcript.word_count }, 'Sermon transcript imported');
  return { sermon: formatSermon(updated), transcript };
}

/** Retrieve an imported transcript from the Django service. */
async function getTranscript(sermonId, language = 'en', userRole) {
  const sermon = await prisma.sermon.findUnique({ where: { id: sermonId } });
  if (!sermon || (!PRIVILEGED_CONTENT_ROLES.includes(userRole) && sermon.status !== 'PUBLISHED')) {
    throw new NotFoundError('Sermon');
  }

  try {
    const response = await pythonClient.get(
      `/internal/v1/sermons/${encodeURIComponent(sermonId)}/transcript`,
      { params: { language } },
    );
    const transcript = response.data?.data;
    if (!transcript) {
      throw new ExternalServiceError(
        'Transcript service returned an unexpected response.',
        'PythonTranscriptService',
      );
    }

    if (sermon.transcriptionStatus !== 'COMPLETED') {
      await prisma.sermon.update({
        where: { id: sermonId },
        data: { transcriptionStatus: 'COMPLETED' },
      });
    }

    return { status: 'COMPLETED', transcript };
  } catch (err) {
    if (err.response?.status === 404) {
      return { status: 'PENDING', transcript: null, message: 'No transcript has been imported for this sermon.' };
    }
    logger.warn({ err, sermonId }, 'Could not fetch transcript from Python service');
    if (err instanceof ExternalServiceError) throw err;
    throw new ExternalServiceError(
      'Transcript service is currently unavailable. Please try again later.',
      'PythonTranscriptService',
    );
  }
}

/**
 * Callback from Python service to update transcription status.
 */
async function updateTranscriptionStatus(sermonId, status, transcriptUrl) {
  const sermon = await prisma.sermon.findUnique({ where: { id: sermonId } });
  if (!sermon) throw new NotFoundError('Sermon');

  const updated = await prisma.sermon.update({
    where: { id: sermonId },
    data: {
      transcriptionStatus: status,
      ...(transcriptUrl && { transcriptUrl }),
    },
  });
  return formatSermon(updated);
}

module.exports = {
  listSermons,
  getSermonById,
  createSermon,
  updateSermon,
  deleteSermon,
  importTranscript,
  getTranscript,
  updateTranscriptionStatus,
};
