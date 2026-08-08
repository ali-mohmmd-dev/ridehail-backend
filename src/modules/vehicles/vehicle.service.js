const driverRepo = require('../drivers/driver.repository');

const DEFAULT_RADIUS_METERS = 5000;

async function getActiveTypes({ lat, lng, radiusMeters = DEFAULT_RADIUS_METERS } = {}) {
  const rows = await driverRepo.countActiveVehicleTypes(lat ?? null, lng ?? null, radiusMeters);
  return {
    activeTypes: rows.map((row) => ({
      type: row.type,
      onlineDrivers: Number(row.onlineDrivers),
    })),
  };
}

module.exports = { getActiveTypes };
