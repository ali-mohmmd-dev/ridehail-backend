const http = require('http');
const { Server } = require('socket.io');

const app = require('./app');
const env = require('./config/env');
const logger = require('./utils/logger');
const prisma = require('./db/prisma');
const redis = require('./db/redis');
const { verifyAccessToken } = require('./utils/jwt');
const driverService = require('./modules/drivers/driver.service');

const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: env.corsOrigin },
});

// Authenticate socket connections using the same JWT as the REST API.
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Missing auth token'));
  try {
    socket.user = verifyAccessToken(token);
    next();
  } catch {
    next(new Error('Invalid or expired token'));
  }
});

io.on('connection', (socket) => {
  const userId = socket.user.sub;
  const role = socket.user.role;

  logger.info({ userId, role }, 'Socket connected');

  socket.join(`user:${userId}`);
  if (role === 'DRIVER') {
    socket.join(`driver:${userId}`);
  }

  socket.on('trip:subscribe', (tripId) => {
    if (typeof tripId === 'string' && tripId.length > 0) {
      socket.join(`trip:${tripId}`);
    }
  });

  socket.on('driver:location', async ({ lat, lng } = {}) => {
    if (role !== 'DRIVER') return;
    if (typeof lat !== 'number' || typeof lng !== 'number') return;

    try {
      const result = await driverService.updateLocation(userId, lat, lng);
      io.to(`driver:${userId}`).emit('driver:location', result);

      const driver = await prisma.driver.findUnique({ where: { userId } });
      if (driver) {
        const activeTrip = await prisma.trip.findFirst({
          where: {
            driverId: driver.id,
            status: { in: ['ARRIVING', 'IN_PROGRESS', 'MATCHED'] },
          },
        });
        if (activeTrip) {
          io.to(`trip:${activeTrip.id}`).emit('driver:location', {
            ...result,
            tripId: activeTrip.id,
          });
          io.to(`user:${activeTrip.riderId}`).emit('driver:location', {
            ...result,
            tripId: activeTrip.id,
          });
        }
      }
    } catch (err) {
      logger.warn({ err, userId }, 'Failed to handle driver:location socket event');
    }
  });

  socket.on('disconnect', () => {
    logger.info({ userId }, 'Socket disconnected');
  });
});

app.set('io', io);

server.listen(env.port, () => {
  logger.info(`Backend listening on port ${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully`);
  server.close(async () => {
    await prisma.$disconnect();
    redis.disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
