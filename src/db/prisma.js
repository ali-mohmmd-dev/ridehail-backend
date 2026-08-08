const { PrismaClient } = require('@prisma/client');
const env = require('../config/env');

// Reuse a single PrismaClient instance across the app (and across
// nodemon hot-reloads in dev) to avoid exhausting DB connections.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__prisma ||
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.nodeEnv === 'development') {
  globalForPrisma.__prisma = prisma;
}

module.exports = prisma;