'use strict';

const Joi = require('joi');

const createSermonSchema = Joi.object({
  title: Joi.string().trim().min(2).max(300).required(),
  preacher: Joi.string().trim().min(2).max(200).optional(),
  speaker: Joi.string().trim().min(2).max(200).optional(),
  sermonDate: Joi.date().iso().optional(),
  preachedAt: Joi.date().iso().optional(),
  series: Joi.string().trim().max(200).allow('', null).optional(),
  description: Joi.string().trim().max(5000).allow('', null).optional(),
  duration: Joi.number().allow('', null).optional(),
  tags: Joi.any().optional(),
  audioUrl: Joi.string().allow('', null).optional(),
  videoUrl: Joi.string().allow('', null).optional(),
  thumbnailUrl: Joi.string().allow('', null).optional(),
  status: Joi.string().valid('DRAFT', 'PUBLISHED', 'ARCHIVED').default('DRAFT'),
}).or('preacher', 'speaker');

const updateSermonSchema = Joi.object({
  title: Joi.string().trim().min(2).max(300).optional(),
  preacher: Joi.string().trim().min(2).max(200).optional(),
  speaker: Joi.string().trim().min(2).max(200).optional(),
  sermonDate: Joi.date().iso().optional(),
  preachedAt: Joi.date().iso().optional(),
  series: Joi.string().trim().max(200).allow('', null).optional(),
  description: Joi.string().trim().max(5000).allow('', null).optional(),
  duration: Joi.number().allow('', null).optional(),
  tags: Joi.any().optional(),
  audioUrl: Joi.string().allow('', null).optional(),
  videoUrl: Joi.string().allow('', null).optional(),
  thumbnailUrl: Joi.string().allow('', null).optional(),
  status: Joi.string().valid('DRAFT', 'PUBLISHED', 'ARCHIVED').optional(),
  transcriptUrl: Joi.string().allow('', null).optional(),
});

const sermonQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid('DRAFT', 'PUBLISHED', 'ARCHIVED').optional(),
  search: Joi.string().trim().max(100).optional(),
  series: Joi.string().trim().max(200).optional(),
  preacher: Joi.string().trim().max(200).optional(),
  sort: Joi.string().optional(),
});

const transcriptionJobSchema = Joi.object({
  priority: Joi.string().valid('LOW', 'NORMAL', 'HIGH').default('NORMAL'),
  language: Joi.string().max(10).default('en'),
});

const transcriptImportSchema = Joi.object({
  format: Joi.string().valid('text', 'srt', 'vtt').default('text'),
  content: Joi.string().trim().min(1).max(1000000).required(),
  language: Joi.string().pattern(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/).default('en'),
  source: Joi.string().valid('manual', 'youtube_captions').default('manual'),
  youtubeVideoId: Joi.string().pattern(/^[A-Za-z0-9_-]{11}$/).allow('').optional(),
});

module.exports = {
  createSermonSchema,
  updateSermonSchema,
  sermonQuerySchema,
  transcriptionJobSchema,
  transcriptImportSchema,
};
