# ridehail-backend

Node.js / Express API for a ride-hailing app with Socket.IO realtime updates, PostgreSQL (PostGIS) for geo matching, Redis, and Prisma ORM.

App roles supported by the API: **RIDER** (client) and **DRIVER**. Admin is not exposed.

## Stack

- Express + Zod validation + Helmet / CORS / rate limiting
- JWT access + rotating refresh tokens (bcrypt passwords)
- Prisma + PostgreSQL / PostGIS
- Redis (ioredis)
- Socket.IO (JWT on connect)

## Local setup

```bash
cp .env.example .env
npm install
docker compose up -d postgres redis
npx prisma migrate dev
npm run dev
```

API: `http://localhost:4000`  
Health: `GET /health`

Full stack in Docker:

```bash
docker compose up --build
```

### Environment

Copy `.env.example` → `.env`. Important vars:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | JWT signing secrets |
| `PORT` | Default `4000` |
| `CORS_ORIGIN` | Allowed origin (`*` for local) |

If Postgres is mapped to a non-default host port, update `DATABASE_URL` accordingly.

## Ride flow

```text
Client books  →  trip REQUESTED
Nearby ONLINE drivers see request (REST + socket trip:available)
Driver accepts (first wins)  →  ARRIVING + pickup OTP for rider
Driver starts with OTP  →  IN_PROGRESS
Driver completes  →  COMPLETED (driver back ONLINE)
```

Client may **cancel** or **edit location** while status is `REQUESTED` / `MATCHED` / `ARRIVING` (before pickup).

## API overview

All protected routes need `Authorization: Bearer <accessToken>`.

### Auth — `/api/auth`

| Method | Path | Body |
| --- | --- | --- |
| POST | `/register` | `phone`, `password`, `fullName`, `role` (`RIDER` \| `DRIVER`) |
| POST | `/login` | `phone`, `password` |
| POST | `/refresh` | `refreshToken` |
| POST | `/logout` | `refreshToken` |

### Vehicles — `/api/vehicles`

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/active` | RIDER / DRIVER | Optional `lat`, `lng`, `radiusMeters` — active vehicle types with ONLINE drivers |

### Drivers — `/api/drivers` (DRIVER only)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/me` | Profile + vehicle |
| POST | `/onboard` | License + vehicle (`type`: `ECONOMY` \| `STANDARD` \| `XL`) |
| PATCH | `/status` | `{ "status": "ONLINE" \| "OFFLINE" }` |
| POST | `/location` | `{ "lat", "lng" }` — PostGIS update |

### Trips — `/api/trips`

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/` | RIDER | Book: pickup/dropoff, `vehicleType`, `passengerCount` |
| GET | `/active` | RIDER / DRIVER | Current non-terminal trip (OTP included for rider) |
| GET | `/nearby` | DRIVER | Nearest `REQUESTED` trips (must be ONLINE) |
| GET | `/` | RIDER / DRIVER | History |
| GET | `/:id` | participant / nearby DRIVER for requests | Details |
| PATCH | `/:id` | RIDER | Edit location before pickup |
| POST | `/:id/accept` | DRIVER | Accept request → `ARRIVING` + OTP |
| POST | `/:id/start` | DRIVER | `{ "otp": "1234" }` → `IN_PROGRESS` |
| POST | `/:id/complete` | DRIVER | Dropoff → `COMPLETED` |
| POST | `/:id/cancel` | RIDER / DRIVER | Before pickup only |
| POST | `/:id/rate` | RIDER | `{ "rating": 1–5 }` after complete |

Also: `GET /api/me` returns `{ userId, role }` for the current token.

## Socket.IO

Connect with:

```js
io(API_URL, { auth: { token: accessToken } })
```

On connect the server joins `user:{userId}` and (for drivers) `driver:{userId}`.

| Event | Direction | Meaning |
| --- | --- | --- |
| `trip:subscribe` | client → server | Join `trip:{id}` room |
| `trip:available` | server → drivers | New nearby request |
| `trip:update` | server → rooms | Status change (OTP only to rider) |
| `trip:taken` | server → clients | Request accepted by someone else |
| `driver:location` | both | Live location while on trip |

## Project layout

```text
src/
  app.js                 Express app
  server.js              HTTP + Socket.IO
  config/                Env
  db/                    Prisma + Redis clients
  middleware/            Auth, validation, errors
  modules/
    auth/
    drivers/
    trips/
    vehicles/
  utils/
prisma/
  schema.prisma
  migrations/
scripts/
  smoke-ride-flow.js     End-to-end API smoke test
```

## Scripts

```bash
npm run dev              # nodemon
npm start                # production node
npx prisma migrate dev   # apply migrations
npx prisma studio        # DB UI
node scripts/smoke-ride-flow.js   # requires API on :4000
```

## PostGIS note

`Driver.currentLocation` is `geography(Point, 4326)`. Prisma types it as `Unsupported`, so location writes/reads and nearest-driver queries use raw SQL in `src/modules/drivers/driver.repository.js` (`ST_SetSRID`, `ST_DWithin`, `ST_Distance`).

## Out of scope (for now)

- Admin APIs / login
- Payments
- Google Directions / turn-by-turn routing (fare uses Haversine estimate)
- Redis pub/sub across multiple API instances
