'use strict';

const pino = require('pino');
const env = require('./env');

const logger = pino({
  level: env.LOG_LEVEL,
  transport:
    env.isDevelopment
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.query.token',
      'req.body.password',
      'password',
      'passwordHash',
      'token',
      'refreshToken',
      'resetToken',
      'emailVerifyToken',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
