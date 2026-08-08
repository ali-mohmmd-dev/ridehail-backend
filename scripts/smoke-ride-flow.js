/**
 * End-to-end smoke test for client/driver ride flow.
 * Run with: node scripts/smoke-ride-flow.js
 * Requires the API to be listening on PORT (default 4000).
 */
const BASE = process.env.API_BASE || 'http://localhost:4000';

async function req(method, path, { token, body, query } = {}) {
  const url = new URL(path, BASE);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v != null) url.searchParams.set(k, String(v));
    }
  }
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path} -> ${res.status}: ${JSON.stringify(data)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const suffix = Date.now().toString().slice(-8);
  const riderPhone = `9000${suffix}`.slice(0, 12);
  const driverPhone = `8000${suffix}`.slice(0, 12);

  console.log('1. Register rider + driver');
  const riderAuth = await req('POST', '/api/auth/register', {
    body: {
      phone: riderPhone,
      password: 'password123',
      fullName: 'Smoke Rider',
      role: 'RIDER',
    },
  });
  const driverAuth = await req('POST', '/api/auth/register', {
    body: {
      phone: driverPhone,
      password: 'password123',
      fullName: 'Smoke Driver',
      role: 'DRIVER',
    },
  });

  console.log('2. Driver onboard + location + online');
  await req('POST', '/api/drivers/onboard', {
    token: driverAuth.accessToken,
    body: {
      licenseNumber: `LIC-${suffix}`,
      vehicle: {
        type: 'ECONOMY',
        make: 'Toyota',
        model: 'Corolla',
        year: 2020,
        plateNumber: `SMK${suffix}`.slice(0, 10),
        color: 'White',
      },
    },
  });
  await req('POST', '/api/drivers/location', {
    token: driverAuth.accessToken,
    body: { lat: 28.6139, lng: 77.209 },
  });
  await req('PATCH', '/api/drivers/status', {
    token: driverAuth.accessToken,
    body: { status: 'ONLINE' },
  });

  console.log('3. Active vehicle types');
  const active = await req('GET', '/api/vehicles/active', {
    token: riderAuth.accessToken,
    query: { lat: 28.6139, lng: 77.209, radiusMeters: 10000 },
  });
  assert(Array.isArray(active.activeTypes), 'activeTypes missing');
  assert(
    active.activeTypes.some((t) => t.type === 'ECONOMY' && t.onlineDrivers >= 1),
    'ECONOMY should be active'
  );

  console.log('4. Rider books trip');
  const booked = await req('POST', '/api/trips', {
    token: riderAuth.accessToken,
    body: {
      pickupLat: 28.614,
      pickupLng: 77.21,
      pickupAddr: 'Connaught Place',
      dropoffLat: 28.5355,
      dropoffLng: 77.391,
      dropoffAddr: 'Noida',
      vehicleType: 'ECONOMY',
      passengerCount: 2,
    },
  });
  assert(booked.trip.status === 'REQUESTED', 'trip should be REQUESTED');
  assert(booked.nearbyDriverCount >= 1, 'should see nearby driver');
  const tripId = booked.trip.id;

  console.log('5. Driver nearby list');
  const nearby = await req('GET', '/api/trips/nearby', {
    token: driverAuth.accessToken,
  });
  assert(nearby.some((t) => t.id === tripId), 'trip should appear nearby');

  console.log('6. Edit location before accept');
  const edited = await req('PATCH', `/api/trips/${tripId}`, {
    token: riderAuth.accessToken,
    body: {
      pickupLat: 28.615,
      pickupLng: 77.211,
      pickupAddr: 'Updated Pickup',
    },
  });
  assert(edited.pickupAddr === 'Updated Pickup', 'pickup addr should update');

  console.log('7. Driver accepts');
  const accepted = await req('POST', `/api/trips/${tripId}/accept`, {
    token: driverAuth.accessToken,
  });
  assert(accepted.status === 'ARRIVING', 'status should be ARRIVING');
  assert(!accepted.pickupOtp, 'driver response must not include OTP');

  const activeRider = await req('GET', '/api/trips/active', {
    token: riderAuth.accessToken,
  });
  assert(activeRider.trip?.pickupOtp, 'rider should see pickup OTP');
  const otp = activeRider.trip.pickupOtp;
  console.log('   OTP:', otp);

  console.log('8. Wrong OTP rejected');
  let wrongOtpFailed = false;
  try {
    await req('POST', `/api/trips/${tripId}/start`, {
      token: driverAuth.accessToken,
      body: { otp: '0000' === otp ? '1111' : '0000' },
    });
  } catch (e) {
    wrongOtpFailed = e.status === 401 && e.data?.error?.code === 'INVALID_OTP';
  }
  assert(wrongOtpFailed, 'wrong OTP should fail with INVALID_OTP');

  console.log('9. Start with correct OTP + complete');
  const started = await req('POST', `/api/trips/${tripId}/start`, {
    token: driverAuth.accessToken,
    body: { otp },
  });
  assert(started.status === 'IN_PROGRESS', 'should be IN_PROGRESS');

  let cancelAfterPickupBlocked = false;
  try {
    await req('POST', `/api/trips/${tripId}/cancel`, {
      token: riderAuth.accessToken,
    });
  } catch (e) {
    cancelAfterPickupBlocked = e.status === 409;
  }
  assert(cancelAfterPickupBlocked, 'cancel after pickup should be blocked');

  const completed = await req('POST', `/api/trips/${tripId}/complete`, {
    token: driverAuth.accessToken,
  });
  assert(completed.status === 'COMPLETED', 'should be COMPLETED');

  console.log('10. Cancel-before-pickup path');
  const booked2 = await req('POST', '/api/trips', {
    token: riderAuth.accessToken,
    body: {
      pickupLat: 28.62,
      pickupLng: 77.22,
      dropoffLat: 28.63,
      dropoffLng: 77.23,
      vehicleType: 'ECONOMY',
      passengerCount: 1,
    },
  });
  const cancelled = await req('POST', `/api/trips/${booked2.trip.id}/cancel`, {
    token: riderAuth.accessToken,
  });
  assert(cancelled.status === 'CANCELLED', 'should be CANCELLED');

  console.log('\nSmoke test PASSED');
}

main().catch((err) => {
  console.error('\nSmoke test FAILED');
  console.error(err);
  process.exit(1);
});
