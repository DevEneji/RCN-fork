'use strict';

const Joi = require('joi');

const email = Joi.string().email().lowercase().trim().max(254);
const name = Joi.string().trim().min(2).max(120).required();
const prayerRequestSchema = Joi.object({
  name, email: email.allow('', null).optional(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  category: Joi.string().trim().max(80).allow('', null).optional(),
  request: Joi.string().trim().min(5).max(10000).required(),
  isConfidential: Joi.boolean().default(false),
});
const testimonySchema = Joi.object({
  name, email: email.allow('', null).optional(),
  category: Joi.string().trim().max(80).allow('', null).optional(),
  testimony: Joi.string().trim().min(5).max(10000).required(),
  sharePublicly: Joi.boolean().default(true),
});
const contactMessageSchema = Joi.object({
  name, email: email.required(),
  subject: Joi.string().trim().min(2).max(200).required(),
  message: Joi.string().trim().min(5).max(10000).required(),
});
const departmentJoinSchema = Joi.object({
  name, email: email.required(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  departmentId: Joi.string().uuid().required(),
  departmentName: Joi.string().trim().max(150).optional(),
  reason: Joi.string().trim().max(2000).allow('', null).optional(),
});
const prayerStatusSchema = Joi.object({ status: Joi.string().valid('PENDING', 'INTERCESSION', 'ANSWERED', 'CLOSED').required() });
const departmentJoinStatusSchema = Joi.object({ status: Joi.string().valid('PENDING', 'APPROVED', 'REJECTED').required() });
const pageLimit = { page: Joi.number().integer().min(1).default(1), limit: Joi.number().integer().min(1).max(100).default(20) };
const testimonyQuerySchema = Joi.object(pageLimit);
const prayerRequestQuerySchema = Joi.object({ ...pageLimit, status: Joi.string().valid('PENDING', 'INTERCESSION', 'ANSWERED', 'CLOSED').optional() });
const contactMessageQuerySchema = Joi.object({ ...pageLimit, unread: Joi.string().valid('true', 'false').optional() });
const departmentJoinQuerySchema = Joi.object({ ...pageLimit, status: Joi.string().valid('PENDING', 'APPROVED', 'REJECTED').optional(), departmentId: Joi.string().uuid().optional() });

module.exports = { prayerRequestSchema, testimonySchema, contactMessageSchema, departmentJoinSchema, prayerStatusSchema, departmentJoinStatusSchema, prayerRequestQuerySchema, testimonyQuerySchema, contactMessageQuerySchema, departmentJoinQuerySchema };
