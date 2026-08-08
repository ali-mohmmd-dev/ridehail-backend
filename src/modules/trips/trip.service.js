const crypto = require('crypto');
const prisma = require('../../db/prisma');
const { AppError } = require('../../middleware/errorHandler');
const driverRepo = require('../drivers/driver.repository');
const { estimateFare } = require('./fare.util');

const MATCH_RADIUS_METERS = 5000;
const ACTIVE_STATUSES = ['REQUESTED', 'MATCHED', 'ARRIVING', 'IN_PROGRESS'];
const PRE_PICKUP_STATUSES = ['REQUESTED', 'MATCHED', 'ARRIVING'];

function generatePickupOtp() {
  return String(crypto.randomInt(0, 10000)).padStart(4, '0');
}

function stripOtp(trip) {
  if (!trip) return trip;
  const { pickupOtp, pickupOtpExpiresAt, ...rest } = trip;
  return rest;
}

function withOtpForAudience(trip, requester) {
  if (!trip) return trip;
  const isRider = trip.riderId === requester.sub || trip.rider?.id === requester.sub;
  if (isRider) return trip;
  return stripOtp(trip);
}

async function assertNoActiveTripForRider(riderId) {
  const existing = await prisma.trip.findFirst({
    where: { riderId, status: { in: ACTIVE_STATUSES } },
  });
  if (existing) {
    throw new AppError('You already have an active trip', 409, 'ACTIVE_TRIP_EXISTS');
  }
}

async function requestTrip(riderId, input) {
  await assertNoActiveTripForRider(riderId);

  const fare = estimateFare(input);

  const trip = await prisma.trip.create({
    data: {
      riderId,
      pickupLat: input.pickupLat,
      pickupLng: input.pickupLng,
      pickupAddr: input.pickupAddr,
      dropoffLat: input.dropoffLat,
      dropoffLng: input.dropoffLng,
      dropoffAddr: input.dropoffAddr,
      vehicleType: input.vehicleType,
      passengerCount: input.passengerCount,
      estimatedFare: fare.estimatedFare,
      distanceMeters: fare.distanceMeters,
      durationSeconds: fare.durationSeconds,
      status: 'REQUESTED',
    },
  });

  const candidates = await driverRepo.findNearestAvailableDrivers(
    input.pickupLat,
    input.pickupLng,
    MATCH_RADIUS_METERS,
    20,
    input.vehicleType
  );

  return {
    trip: stripOtp(trip),
    nearbyDriverCount: candidates.length,
    nearbyDrivers: candidates.map((c) => ({
      driverId: c.driverId,
      userId: c.userId,
      distanceMeters: Number(c.distanceMeters),
      rating: c.rating,
      vehicleType: c.vehicleType,
    })),
  };
}

async function listNearbyTrips(driverUserId, { radiusMeters = MATCH_RADIUS_METERS, limit = 20 } = {}) {
  const driver = await prisma.driver.findUnique({
    where: { userId: driverUserId },
    include: { vehicle: true },
  });
  if (!driver) throw new AppError('Driver profile not found', 404, 'NOT_FOUND');
  if (driver.status !== 'ONLINE') {
    throw new AppError('Go online to see nearby requests', 409, 'DRIVER_OFFLINE');
  }
  if (!driver.vehicle) {
    throw new AppError('Complete onboarding before viewing requests', 409, 'ONBOARDING_INCOMPLETE');
  }

  const rows = await driverRepo.findNearbyRequestedTrips(
    driver.id,
    radiusMeters,
    limit,
    driver.vehicle.type
  );

  return rows.map((row) => ({
    id: row.id,
    riderId: row.riderId,
    riderName: row.riderName,
    riderPhone: row.riderPhone,
    status: row.status,
    vehicleType: row.vehicleType,
    passengerCount: row.passengerCount,
    pickupLat: row.pickupLat,
    pickupLng: row.pickupLng,
    pickupAddr: row.pickupAddr,
    dropoffLat: row.dropoffLat,
    dropoffLng: row.dropoffLng,
    dropoffAddr: row.dropoffAddr,
    estimatedFare: row.estimatedFare,
    distanceMeters: row.distanceMeters,
    durationSeconds: row.durationSeconds,
    requestedAt: row.requestedAt,
    distanceMetersFromDriver: Number(row.distanceMetersFromDriver),
  }));
}

async function getActiveTrip(requester) {
  if (requester.role === 'DRIVER') {
    const driver = await prisma.driver.findUnique({ where: { userId: requester.sub } });
    if (!driver) return null;
    const trip = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: { in: ACTIVE_STATUSES } },
      include: {
        driver: { include: { user: true, vehicle: true } },
        rider: { select: { id: true, fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return withOtpForAudience(trip, requester);
  }

  const trip = await prisma.trip.findFirst({
    where: { riderId: requester.sub, status: { in: ACTIVE_STATUSES } },
    include: {
      driver: { include: { user: true, vehicle: true } },
      rider: { select: { id: true, fullName: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return withOtpForAudience(trip, requester);
}

async function getTrip(tripId, requester) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      driver: { include: { user: true, vehicle: true } },
      rider: { select: { id: true, fullName: true, phone: true } },
    },
  });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');

  const isRider = trip.riderId === requester.sub;
  const isAssignedDriver = trip.driver?.userId === requester.sub;
  const isDriverPeekingRequest = requester.role === 'DRIVER' && trip.status === 'REQUESTED';

  if (!isRider && !isAssignedDriver && !isDriverPeekingRequest) {
    throw new AppError('Not authorized to view this trip', 403, 'FORBIDDEN');
  }

  // Unassigned drivers viewing a request never receive the OTP
  if (isDriverPeekingRequest && !isAssignedDriver) {
    return stripOtp(trip);
  }

  return withOtpForAudience(trip, requester);
}

async function listMyTrips(requester) {
  if (requester.role === 'DRIVER') {
    const driver = await prisma.driver.findUnique({ where: { userId: requester.sub } });
    const trips = await prisma.trip.findMany({
      where: { driverId: driver?.id },
      orderBy: { createdAt: 'desc' },
    });
    return trips.map(stripOtp);
  }
  const trips = await prisma.trip.findMany({
    where: { riderId: requester.sub },
    orderBy: { createdAt: 'desc' },
  });
  // Rider history can include OTP only for active pre-pickup; strip for list cleanliness
  return trips.map((t) => (PRE_PICKUP_STATUSES.includes(t.status) ? t : stripOtp(t)));
}

async function acceptTrip(tripId, driverUserId) {
  const driver = await prisma.driver.findUnique({
    where: { userId: driverUserId },
    include: { vehicle: true },
  });
  if (!driver) throw new AppError('Driver profile not found', 404, 'NOT_FOUND');
  if (driver.status !== 'ONLINE') {
    throw new AppError('You must be online to accept a trip', 409, 'DRIVER_OFFLINE');
  }
  if (!driver.vehicle) {
    throw new AppError('Complete onboarding before accepting trips', 409, 'ONBOARDING_INCOMPLETE');
  }

  const otp = generatePickupOtp();
  const now = new Date();

  const accepted = await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.findUnique({ where: { id: tripId } });
    if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
    if (trip.status !== 'REQUESTED') {
      throw new AppError('Trip is no longer available', 409, 'TRIP_UNAVAILABLE');
    }
    if (trip.vehicleType !== driver.vehicle.type) {
      throw new AppError('Vehicle type does not match this request', 409, 'VEHICLE_TYPE_MISMATCH');
    }

    const lockedDriver = await tx.driver.findUnique({ where: { id: driver.id } });
    if (!lockedDriver || lockedDriver.status !== 'ONLINE') {
      throw new AppError('Driver is no longer available', 409, 'DRIVER_OFFLINE');
    }

    await tx.driver.update({ where: { id: driver.id }, data: { status: 'ON_TRIP' } });

    return tx.trip.update({
      where: { id: tripId },
      data: {
        status: 'ARRIVING',
        driverId: driver.id,
        matchedAt: now,
        pickupOtp: otp,
        pickupOtpExpiresAt: null,
      },
      include: {
        driver: { include: { user: true, vehicle: true } },
        rider: { select: { id: true, fullName: true, phone: true } },
      },
    });
  });

  return accepted;
}

async function editTrip(tripId, riderId, input) {
  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.riderId !== riderId) throw new AppError('Not your trip', 403, 'FORBIDDEN');
  if (!PRE_PICKUP_STATUSES.includes(trip.status)) {
    throw new AppError('Cannot edit location after pickup', 409, 'INVALID_STATE');
  }

  const next = {
    pickupLat: input.pickupLat ?? trip.pickupLat,
    pickupLng: input.pickupLng ?? trip.pickupLng,
    pickupAddr: input.pickupAddr !== undefined ? input.pickupAddr : trip.pickupAddr,
    dropoffLat: input.dropoffLat ?? trip.dropoffLat,
    dropoffLng: input.dropoffLng ?? trip.dropoffLng,
    dropoffAddr: input.dropoffAddr !== undefined ? input.dropoffAddr : trip.dropoffAddr,
  };

  const fare = estimateFare(next);

  const updated = await prisma.trip.update({
    where: { id: tripId },
    data: {
      ...next,
      estimatedFare: fare.estimatedFare,
      distanceMeters: fare.distanceMeters,
      durationSeconds: fare.durationSeconds,
    },
    include: {
      driver: { include: { user: true, vehicle: true } },
      rider: { select: { id: true, fullName: true, phone: true } },
    },
  });

  return updated;
}

async function startTrip(tripId, driverUserId, otp) {
  const trip = await loadTripForDriver(tripId, driverUserId);
  requireStatus(trip, 'ARRIVING');

  if (!trip.pickupOtp || trip.pickupOtp !== otp) {
    throw new AppError('Invalid pickup OTP', 401, 'INVALID_OTP');
  }

  return prisma.trip.update({
    where: { id: tripId },
    data: {
      status: 'IN_PROGRESS',
      startedAt: new Date(),
      pickupOtp: null,
      pickupOtpExpiresAt: null,
    },
    include: {
      driver: { include: { user: true, vehicle: true } },
      rider: { select: { id: true, fullName: true, phone: true } },
    },
  });
}

async function completeTrip(tripId, driverUserId) {
  const trip = await loadTripForDriver(tripId, driverUserId);
  requireStatus(trip, 'IN_PROGRESS');

  return prisma.$transaction(async (tx) => {
    const updated = await tx.trip.update({
      where: { id: tripId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        finalFare: trip.estimatedFare,
      },
      include: {
        driver: { include: { user: true, vehicle: true } },
        rider: { select: { id: true, fullName: true, phone: true } },
      },
    });
    await tx.driver.update({ where: { id: trip.driverId }, data: { status: 'ONLINE' } });
    return updated;
  });
}

async function cancelTrip(tripId, requester) {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: { driver: true },
  });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');

  const isRider = trip.riderId === requester.sub;
  const isAssignedDriver = trip.driver?.userId === requester.sub;
  if (!isRider && !isAssignedDriver) {
    throw new AppError('Not authorized to cancel this trip', 403, 'FORBIDDEN');
  }

  if (['COMPLETED', 'CANCELLED'].includes(trip.status)) {
    throw new AppError('Trip is already finished', 409, 'INVALID_STATE');
  }

  if (!PRE_PICKUP_STATUSES.includes(trip.status)) {
    throw new AppError('Cannot cancel after pickup', 409, 'INVALID_STATE');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.trip.update({
      where: { id: tripId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        pickupOtp: null,
        pickupOtpExpiresAt: null,
      },
      include: {
        driver: { include: { user: true, vehicle: true } },
        rider: { select: { id: true, fullName: true, phone: true } },
      },
    });
    if (trip.driverId) {
      await tx.driver.update({ where: { id: trip.driverId }, data: { status: 'ONLINE' } });
    }
    return updated;
  });
}

async function rateTrip(tripId, riderId, rating) {
  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (trip.riderId !== riderId) throw new AppError('Not your trip', 403, 'FORBIDDEN');
  if (trip.status !== 'COMPLETED') {
    throw new AppError('Can only rate completed trips', 409, 'INVALID_STATE');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.trip.update({ where: { id: tripId }, data: { riderRating: rating } });

    if (trip.driverId) {
      const driver = await tx.driver.findUnique({ where: { id: trip.driverId } });
      const tripCount = await tx.trip.count({
        where: { driverId: trip.driverId, riderRating: { not: null } },
      });
      const newRating = (driver.rating * (tripCount - 1) + rating) / tripCount;
      await tx.driver.update({
        where: { id: trip.driverId },
        data: { rating: Math.round(newRating * 100) / 100 },
      });
    }

    return stripOtp(updated);
  });
}

// -------------------- helpers --------------------

function assertParticipant(trip, requester) {
  const isRider = trip.riderId === requester.sub;
  const isDriver = trip.driver?.userId === requester.sub;
  if (!isRider && !isDriver) {
    throw new AppError('Not authorized to view this trip', 403, 'FORBIDDEN');
  }
}

async function loadTripForDriver(tripId, driverUserId) {
  const driver = await prisma.driver.findUnique({ where: { userId: driverUserId } });
  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip) throw new AppError('Trip not found', 404, 'NOT_FOUND');
  if (!driver || trip.driverId !== driver.id) {
    throw new AppError('Not authorized for this trip', 403, 'FORBIDDEN');
  }
  return trip;
}

function requireStatus(trip, expected) {
  if (trip.status !== expected) {
    throw new AppError(
      `Trip must be ${expected} for this action (currently ${trip.status})`,
      409,
      'INVALID_STATE'
    );
  }
}

module.exports = {
  requestTrip,
  listNearbyTrips,
  getActiveTrip,
  getTrip,
  listMyTrips,
  acceptTrip,
  editTrip,
  startTrip,
  completeTrip,
  cancelTrip,
  rateTrip,
  stripOtp,
  MATCH_RADIUS_METERS,
};
