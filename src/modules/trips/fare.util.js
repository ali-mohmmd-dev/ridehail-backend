const BASE_FARE = 2.5; // currency units
const PER_KM = 0.9;
const PER_MINUTE = 0.15;
const AVG_SPEED_KMH = 30; // used to estimate duration from distance until real routing is wired in

const EARTH_RADIUS_M = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine straight-line distance in meters. This is a stand-in for a
 * real routing API (e.g. Google Directions) which would give actual
 * road distance/duration — swap this out once that integration exists.
 */
function distanceMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

function estimateFare({ pickupLat, pickupLng, dropoffLat, dropoffLng }) {
  const meters = distanceMeters(pickupLat, pickupLng, dropoffLat, dropoffLng);
  const km = meters / 1000;
  const durationSeconds = Math.round((km / AVG_SPEED_KMH) * 3600);
  const fare = BASE_FARE + km * PER_KM + (durationSeconds / 60) * PER_MINUTE;

  return {
    distanceMeters: Math.round(meters),
    durationSeconds,
    estimatedFare: Math.round(fare * 100) / 100,
  };
}

module.exports = { estimateFare, distanceMeters };
