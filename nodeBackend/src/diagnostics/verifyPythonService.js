'use strict';

const env = require('../config/env');
const logger = require('../config/logger');
const pythonClient = require('../services/pythonClient');

async function verifyPythonService() {
  const expectedUrl = 'https://rcn-anambra-django-api.onrender.com';
  const configuredUrl = (env.PYTHON_SERVICE_URL || '').replace(/\/+$/, '');

  if (configuredUrl !== expectedUrl) {
    logger.error(
      { configuredUrl },
      'DJANGO PRODUCTION INTEGRATION TEST: unexpected service URL'
    );
    return;
  }

  if (!env.SERVICE_JWT_SECRET) {
    logger.error(
      'DJANGO PRODUCTION INTEGRATION TEST: service JWT secret is missing'
    );
    return;
  }

  try {
    const response = await pythonClient.get(
      '/internal/v1/sermons/transcripts/search',
      { params: { q: 'prayer', limit: 1 } }
    );

    const body = response.data || {};
    const records = Array.isArray(body.data) ? body.data : [];

    logger.info(
      {
        target: configuredUrl,
        status: response.status,
        success: body.success === true,
        recordsReturned: records.length,
      },
      'DJANGO PRODUCTION INTEGRATION TEST: completed'
    );
  } catch (error) {
    logger.error(
      {
        status: error.response?.status || null,
        message: error.response?.data?.message || error.message,
      },
      'DJANGO PRODUCTION INTEGRATION TEST: failed'
    );
  }
}

module.exports = verifyPythonService;
