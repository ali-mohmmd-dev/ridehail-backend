const Redis = require('ioredis');
const env = require('../config/env');
const logger = require('../utils/logger');

const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: 3,
});

redis.on('error', (err) => logger.error({ err }, 'Redis connection error'));
redis.on('connect', () => logger.info('Redis connected'));

module.exports = redis;
