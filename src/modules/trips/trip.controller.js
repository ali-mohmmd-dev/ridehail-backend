const tripService = require('./trip.service');

function emitTripUpdate(io, trip, { includeOtpForRider = true } = {}) {
  if (!io || !trip) return;

  const riderPayload = includeOtpForRider ? trip : tripService.stripOtp(trip);
  const publicPayload = tripService.stripOtp(trip);

  io.to(`trip:${trip.id}`).emit('trip:update', publicPayload);
  io.to(`user:${trip.riderId}`).emit('trip:update', riderPayload);

  const driverUserId = trip.driver?.userId;
  if (driverUserId) {
    io.to(`user:${driverUserId}`).emit('trip:update', publicPayload);
    io.to(`driver:${driverUserId}`).emit('trip:update', publicPayload);
  }
}

async function requestTrip(req, res, next) {
  try {
    const result = await tripService.requestTrip(req.user.sub, req.body);
    const io = req.app.get('io');

    for (const driver of result.nearbyDrivers) {
      io?.to(`driver:${driver.userId}`).emit('trip:available', {
        ...result.trip,
        distanceMetersFromDriver: driver.distanceMeters,
      });
      io?.to(`user:${driver.userId}`).emit('trip:available', {
        ...result.trip,
        distanceMetersFromDriver: driver.distanceMeters,
      });
    }

    res.status(201).json({
      trip: result.trip,
      nearbyDriverCount: result.nearbyDriverCount,
    });
  } catch (err) {
    next(err);
  }
}

async function listNearby(req, res, next) {
  try {
    const trips = await tripService.listNearbyTrips(req.user.sub, req.query);
    res.json(trips);
  } catch (err) {
    next(err);
  }
}

async function getActive(req, res, next) {
  try {
    const trip = await tripService.getActiveTrip(req.user);
    res.json({ trip });
  } catch (err) {
    next(err);
  }
}

async function getTrip(req, res, next) {
  try {
    const trip = await tripService.getTrip(req.params.id, req.user);
    res.json(trip);
  } catch (err) {
    next(err);
  }
}

async function listMyTrips(req, res, next) {
  try {
    const trips = await tripService.listMyTrips(req.user);
    res.json(trips);
  } catch (err) {
    next(err);
  }
}

async function accept(req, res, next) {
  try {
    const trip = await tripService.acceptTrip(req.params.id, req.user.sub);
    const io = req.app.get('io');

    emitTripUpdate(io, trip, { includeOtpForRider: true });
    io?.emit('trip:taken', { tripId: trip.id });

    // Driver response should not include OTP
    res.json(tripService.stripOtp(trip));
  } catch (err) {
    next(err);
  }
}

async function edit(req, res, next) {
  try {
    const trip = await tripService.editTrip(req.params.id, req.user.sub, req.body);
    emitTripUpdate(req.app.get('io'), trip, { includeOtpForRider: true });
    res.json(trip);
  } catch (err) {
    next(err);
  }
}

async function start(req, res, next) {
  try {
    const trip = await tripService.startTrip(req.params.id, req.user.sub, req.body.otp);
    emitTripUpdate(req.app.get('io'), trip, { includeOtpForRider: false });
    res.json(tripService.stripOtp(trip));
  } catch (err) {
    next(err);
  }
}

async function complete(req, res, next) {
  try {
    const trip = await tripService.completeTrip(req.params.id, req.user.sub);
    emitTripUpdate(req.app.get('io'), trip, { includeOtpForRider: false });
    res.json(tripService.stripOtp(trip));
  } catch (err) {
    next(err);
  }
}

async function cancel(req, res, next) {
  try {
    const trip = await tripService.cancelTrip(req.params.id, req.user);
    emitTripUpdate(req.app.get('io'), trip, { includeOtpForRider: false });
    res.json(tripService.stripOtp(trip));
  } catch (err) {
    next(err);
  }
}

async function rate(req, res, next) {
  try {
    const trip = await tripService.rateTrip(req.params.id, req.user.sub, req.body.rating);
    res.json(trip);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  requestTrip,
  listNearby,
  getActive,
  getTrip,
  listMyTrips,
  accept,
  edit,
  start,
  complete,
  cancel,
  rate,
};
