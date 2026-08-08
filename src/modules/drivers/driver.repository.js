const prisma = require('../../db/prisma');

/**
 * Updates a driver's live location. Uses raw SQL because Prisma's
 * client API doesn't support the `geography` PostGIS type directly
 * (see schema.prisma: currentLocation is declared Unsupported()).
 */
async function updateDriverLocation(driverId, lat, lng) {
  await prisma.$executeRaw`
    UPDATE "Driver"
    SET "currentLocation" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        "locationUpdatedAt" = now()
    WHERE id = ${driverId}
  `;
}

/**
 * Finds ONLINE drivers within radiusMeters of (lat, lng), nearest first.
 * Optionally filters by vehicle type.
 */
async function findNearestAvailableDrivers(lat, lng, radiusMeters = 5000, limit = 20, vehicleType = null) {
  if (vehicleType) {
    return prisma.$queryRaw`
      SELECT
        d.id AS "driverId",
        d."userId",
        d.rating,
        v.type AS "vehicleType",
        ST_Distance(d."currentLocation", ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography) AS "distanceMeters"
      FROM "Driver" d
      INNER JOIN "Vehicle" v ON v."driverId" = d.id
      WHERE d.status = 'ONLINE'
        AND d."currentLocation" IS NOT NULL
        AND v.type = ${vehicleType}::"VehicleType"
        AND ST_DWithin(
          d."currentLocation",
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${radiusMeters}
        )
      ORDER BY "distanceMeters" ASC
      LIMIT ${limit}
    `;
  }

  return prisma.$queryRaw`
    SELECT
      d.id AS "driverId",
      d."userId",
      d.rating,
      v.type AS "vehicleType",
      ST_Distance(d."currentLocation", ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography) AS "distanceMeters"
    FROM "Driver" d
    INNER JOIN "Vehicle" v ON v."driverId" = d.id
    WHERE d.status = 'ONLINE'
      AND d."currentLocation" IS NOT NULL
      AND ST_DWithin(
        d."currentLocation",
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        ${radiusMeters}
      )
    ORDER BY "distanceMeters" ASC
    LIMIT ${limit}
  `;
}

/**
 * Counts ONLINE drivers (with location + vehicle) grouped by vehicle type.
 * When lat/lng provided, only drivers within radiusMeters are counted.
 */
async function countActiveVehicleTypes(lat = null, lng = null, radiusMeters = 5000) {
  if (lat != null && lng != null) {
    return prisma.$queryRaw`
      SELECT
        v.type AS type,
        COUNT(*)::int AS "onlineDrivers"
      FROM "Driver" d
      INNER JOIN "Vehicle" v ON v."driverId" = d.id
      WHERE d.status = 'ONLINE'
        AND d."currentLocation" IS NOT NULL
        AND ST_DWithin(
          d."currentLocation",
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${radiusMeters}
        )
      GROUP BY v.type
      ORDER BY v.type ASC
    `;
  }

  return prisma.$queryRaw`
    SELECT
      v.type AS type,
      COUNT(*)::int AS "onlineDrivers"
    FROM "Driver" d
    INNER JOIN "Vehicle" v ON v."driverId" = d.id
    WHERE d.status = 'ONLINE'
      AND d."currentLocation" IS NOT NULL
    GROUP BY v.type
    ORDER BY v.type ASC
  `;
}

/**
 * REQUESTED trips near a driver's current location, nearest first.
 */
async function findNearbyRequestedTrips(driverId, radiusMeters = 5000, limit = 20, vehicleType = null) {
  if (vehicleType) {
    return prisma.$queryRaw`
      SELECT
        t.id,
        t."riderId",
        t.status,
        t."vehicleType",
        t."passengerCount",
        t."pickupLat",
        t."pickupLng",
        t."pickupAddr",
        t."dropoffLat",
        t."dropoffLng",
        t."dropoffAddr",
        t."estimatedFare",
        t."distanceMeters",
        t."durationSeconds",
        t."requestedAt",
        u."fullName" AS "riderName",
        u.phone AS "riderPhone",
        ST_Distance(
          d."currentLocation",
          ST_SetSRID(ST_MakePoint(t."pickupLng", t."pickupLat"), 4326)::geography
        ) AS "distanceMetersFromDriver"
      FROM "Trip" t
      INNER JOIN "Driver" d ON d.id = ${driverId}
      INNER JOIN "User" u ON u.id = t."riderId"
      WHERE t.status = 'REQUESTED'
        AND t."vehicleType" = ${vehicleType}::"VehicleType"
        AND d."currentLocation" IS NOT NULL
        AND ST_DWithin(
          d."currentLocation",
          ST_SetSRID(ST_MakePoint(t."pickupLng", t."pickupLat"), 4326)::geography,
          ${radiusMeters}
        )
      ORDER BY "distanceMetersFromDriver" ASC
      LIMIT ${limit}
    `;
  }

  return prisma.$queryRaw`
    SELECT
      t.id,
      t."riderId",
      t.status,
      t."vehicleType",
      t."passengerCount",
      t."pickupLat",
      t."pickupLng",
      t."pickupAddr",
      t."dropoffLat",
      t."dropoffLng",
      t."dropoffAddr",
      t."estimatedFare",
      t."distanceMeters",
      t."durationSeconds",
      t."requestedAt",
      u."fullName" AS "riderName",
      u.phone AS "riderPhone",
      ST_Distance(
        d."currentLocation",
        ST_SetSRID(ST_MakePoint(t."pickupLng", t."pickupLat"), 4326)::geography
      ) AS "distanceMetersFromDriver"
    FROM "Trip" t
    INNER JOIN "Driver" d ON d.id = ${driverId}
    INNER JOIN "User" u ON u.id = t."riderId"
    WHERE t.status = 'REQUESTED'
      AND d."currentLocation" IS NOT NULL
      AND ST_DWithin(
        d."currentLocation",
        ST_SetSRID(ST_MakePoint(t."pickupLng", t."pickupLat"), 4326)::geography,
        ${radiusMeters}
      )
    ORDER BY "distanceMetersFromDriver" ASC
    LIMIT ${limit}
  `;
}

module.exports = {
  updateDriverLocation,
  findNearestAvailableDrivers,
  countActiveVehicleTypes,
  findNearbyRequestedTrips,
};
