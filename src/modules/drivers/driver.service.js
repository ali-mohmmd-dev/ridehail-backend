const prisma = require('../../db/prisma');
const { AppError } = require('../../middleware/errorHandler');
const driverRepo = require('./driver.repository');

async function getDriverByUserId(userId) {
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: { vehicle: true },
  });
  if (!driver) {
    throw new AppError('Driver profile not found', 404, 'NOT_FOUND');
  }
  return driver;
}

async function completeOnboarding(userId, { licenseNumber, vehicle }) {
  const driver = await getDriverByUserId(userId);

  const updated = await prisma.driver.update({
    where: { id: driver.id },
    data: {
      licenseNumber,
      vehicle: {
        upsert: {
          create: vehicle,
          update: vehicle,
        },
      },
    },
    include: { vehicle: true },
  });

  return updated;
}

async function setStatus(userId, status) {
  const driver = await getDriverByUserId(userId);

  if (driver.licenseNumber === 'PENDING' || !driver.vehicle) {
    throw new AppError('Complete onboarding before going online', 409, 'ONBOARDING_INCOMPLETE');
  }

  if (driver.status === 'ON_TRIP' && status === 'OFFLINE') {
    throw new AppError('Cannot go offline while on an active trip', 409, 'TRIP_IN_PROGRESS');
  }

  return prisma.driver.update({
    where: { id: driver.id },
    data: { status },
  });
}

async function updateLocation(userId, lat, lng) {
  const driver = await getDriverByUserId(userId);
  await driverRepo.updateDriverLocation(driver.id, lat, lng);
  return { driverId: driver.id, lat, lng };
}

module.exports = { getDriverByUserId, completeOnboarding, setStatus, updateLocation };
