# Ride hailing backend

Node.js/Express API + Socket.IO gateway, PostgreSQL (PostGIS) + Redis, Prisma ORM.

## Local setup

```bash
cp .env.example .env
npm install
docker compose up -d postgres redis
npx prisma migrate dev --name init
npm run dev
```

The API runs on `http://localhost:4000`. Health check: `GET /health`.

To run the whole stack (backend included) in Docker:

```bash
docker compose up --build
```

## What's implemented so far

- **Auth module** (`/api/auth`): register, login, refresh (rotating refresh
  tokens), logout. Passwords hashed with bcrypt, JWT access + refresh tokens.
- **Middleware**: helmet, CORS, rate limiting (global + stricter on login),
  centralized error handling, Zod request validation, JWT auth guard +
  role guard.
- **DB schema** (`prisma/schema.prisma`): User, Driver, Vehicle, Trip,
  RefreshToken. Driver has a PostGIS `geography(Point)` column for live
  location (declared as `Unsupported` in Prisma — updated via raw SQL,
  see note below).
- **Socket.IO gateway**: JWT-authenticated socket connections, trip rooms,
  a placeholder `driver:location` event to build the live-tracking layer on.

## Next up

- Driver matching service (nearest available driver via PostGIS `ST_DWithin`/`ST_Distance`)
- Trip lifecycle endpoints (request → match → arrive → start → complete)
- Fare calculation service
- Wiring Redis pub/sub so location updates fan out across backend instances
- Payments module (Stripe Connect)

## Note on PostGIS + Prisma

Prisma doesn't have first-class support for PostGIS geometry types, so
`Driver.currentLocation` is typed as `Unsupported("geography(Point, 4326)")`.
Reads/writes to that column go through `prisma.$queryRaw` /
`prisma.$executeRaw` (e.g. `ST_SetSRID(ST_MakePoint(lng, lat), 4326)`) rather
than the normal Prisma client API. This will be wrapped in a small
`driver.repository.js` helper in the matching module.
