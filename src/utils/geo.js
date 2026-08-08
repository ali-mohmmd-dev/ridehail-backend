const EARTH_RADIUS_METERS = 6371000;

/**
 * Straight-line distance between two lat/lng points, in meters.
 * Good enough for fare estimates and matching; real turn-by-turn
 * distance/duration should come from the Google Maps Directions API
 * once that's wired in (this is a placeholder for that).
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

const FARE_BASE = 2.5; // currency units
const FARE_PER_KM = 1.2;
const FARE_PER_MIN = 0.25;
const ASSUMED_SPEED_KMH = 30; // used only for the pre-trip estimate

function estimateFare(distanceMeters) {
  const km = distanceMeters / 1000;
  const estimatedMinutes = (km / ASSUMED_SPEED_KMH) * 60;
  const fare = FARE_BASE + km * FARE_PER_KM + estimatedMinutes * FARE_PER_MIN;
  return Math.round(fare * 100) / 100;
}

function calculateFinalFare(distanceMeters, durationSeconds) {
  const km = distanceMeters / 1000;
  const minutes = durationSeconds / 60;
  const fare = FARE_BASE + km * FARE_PER_KM + minutes * FARE_PER_MIN;
  return Math.round(fare * 100) / 100;
}

module.exports = { haversineMeters, estimateFare, calculateFinalFare };
