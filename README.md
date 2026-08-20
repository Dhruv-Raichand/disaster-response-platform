# Disaster Response Coordination Platform

A backend service for creating disaster incidents, resolving their locations,
finding nearby resources, and retrieving community reports.

Built as a 36-hour take-home assignment. Scoped deliberately small — see
[Trade-offs](#trade-offs) for what was cut and why.

## Stack

- **Node.js + Express** — plain JS, no framework scaffolding overhead
- **PostgreSQL** — relational storage for disasters and resources
- **Redis** — caching for the external community-reports service
- **Socket.IO** — real-time `disaster_created` / `disaster_updated` / `disaster_deleted` events
- **JWT** — lightweight mock authentication with two roles
- **Jest + Supertest** — integration tests
- **Docker Compose** — Postgres + Redis for local development
- **Swagger UI** — interactive API docs at `/api-docs`

## Setup

### 1. Start Postgres and Redis

```bash
docker compose up -d
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
```

The defaults match `docker-compose.yml`, so no edits are required for local use.

### 4. Run migrations and seed sample data

```bash
npm run db:migrate
npm run db:seed
```

This creates the `disasters` and `resources` tables and seeds 8 sample
resources around Manhattan/NYC (plus one in London, to prove radius
filtering excludes far-away resources).

### 5. Start the server

```bash
npm start
# or, for auto-reload during development:
npm run dev
```

- API: `http://localhost:3000`
- Swagger docs: `http://localhost:3000/api-docs`
- Real-time test client: `http://localhost:3000/socket-test.html` (open in a
  browser tab, then create/update a disaster from another tab or Postman to
  watch events arrive live)

### 6. Run tests

Tests run against the same Postgres/Redis instances (they're integration
tests, not unit tests with mocks), so make sure `docker compose up -d` and
the migrate/seed steps above have run first.

```bash
npm test
```

### 7. Get a token and try the API

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin"}'
```

Use the returned token as `Authorization: Bearer <token>` on subsequent
requests. Mock users: `admin` and `contributor` (see
[Authorization](#authorization)). A ready-to-import Postman collection is at
`postman_collection.json` — it auto-captures tokens and the created
disaster's id into collection variables as you run requests top-to-bottom.

## Architecture

```
                    ┌─────────────────────┐
                    │       Client        │
                    │ Swagger / Postman / │
                    │ socket-test.html    │
                    └──────────┬──────────┘
                               │ HTTP / WebSocket
                               ▼
                    ┌─────────────────────┐
                    │     Express API     │
                    │                     │
                    │ auth middleware     │
                    │ validation          │
                    │ disasters routes    │
                    │ resources routes    │
                    │ reports routes      │
                    │ Socket.IO emitter   │
                    └──────┬──────┬───────┘
                           │      │
              ┌────────────┘      └──────────────┐
              ▼                                  ▼
      ┌───────────────┐                   ┌──────────────┐
      │  PostgreSQL   │                   │    Redis     │
      │ disasters,    │                   │ reports cache│
      │ resources     │                   └──────┬───────┘
      └───────────────┘                          │
                              ┌──────────────────┴────────────┐
                              ▼                               ▼
                       Geocoder (mock)               Social media (mock)
                       description -> lat/lng          raw posts -> normalized
```

Request flow for `POST /disasters`: validate → resolve location via the
geocoder abstraction → insert row → emit `disaster_created` over Socket.IO →
respond `201`.

Request flow for `GET /disasters/:id/reports`: check disaster exists → Redis
`GET` → hit: return cached; miss: call mock external service → normalize →
Redis `SETEX` (with a longer-lived stale copy) → return. On external failure
with no cache, respond `503` rather than crash (this is exercised live — the
mock service fails ~10% of calls).

## Technical decisions

### Why PostgreSQL (no PostGIS)

Relational storage fits this domain well (structured disasters/resources
with filters on tags/status). I deliberately used **plain PostgreSQL instead
of PostGIS** to avoid extension setup/version friction under a tight time
budget. See [Geospatial search](#geospatial-search) for how radius queries
are still done properly in SQL.

### Geospatial search

Resources are found using the **Haversine formula computed inside SQL**:

```sql
SELECT *, (
  6371 * acos(
    cos(radians(:lat)) * cos(radians(latitude)) *
    cos(radians(longitude) - radians(:lng)) +
    sin(radians(:lat)) * sin(radians(latitude))
  )
) AS distance_km
FROM resources
WHERE distance_km <= :radius
ORDER BY distance_km ASC
```

This keeps the filtering and sorting inside the database rather than pulling
every row into application memory. It is **not** as fast at scale as
PostGIS's `ST_DWithin` + GiST spatial index (Haversine can't use a
btree/GiST index directly, so it's an O(n) scan with trig per row) — that
would be the natural upgrade path for a larger dataset. For the assignment's
scale (a handful of seeded resources), it's a reasonable and honestly-scoped
trade-off. `lat`/`lng` are indexed as a composite btree to at least support
a future bounding-box pre-filter.

### Location resolution

The geocoder is behind an interface (`src/services/geocoder.js`) so the app
isn't coupled to one provider and tests stay deterministic and
network-free:

```
GeocodingService
   ├── MockGeocoder      (default, no API key needed)
   └── NominatimGeocoder (stubbed — not implemented, see below)
```

`MockGeocoder` does simple regex matching against known place names (e.g.
"Manhattan" → `40.7831, -73.9712`) — this is what the assignment explicitly
allows ("a clean mock/fallback implementation is acceptable"). A real
provider would implement the same `resolve(description)` contract.

Location resolution runs **synchronously during disaster creation**. In
production this would likely move to a background job so creation isn't
blocked on a third-party call — see [Trade-offs](#trade-offs).

### Caching strategy

Community reports are cached in Redis with a **60-second TTL**, keyed as
`community-reports:{disasterId}`. Flow:

```
Request → Redis GET → hit? return cached
                     → miss → call mock external service
                             → normalize response
                             → Redis SETEX (60s)
                             → also refresh a 30-minute "stale" backup key
                             → return
```

60s is long enough to meaningfully cut down on repeated calls to a "social
media" style feed while still keeping data reasonably fresh for a live
incident. The stale backup key exists purely so a transient external outage
degrades to slightly-old data instead of a hard failure — a small
availability/freshness trade-off explained further below.

### Handling external API failures

The mock social-media service (`src/services/socialMediaMock.js`)
intentionally fails ~10% of calls and adds artificial latency, to force real
handling rather than a happy-path-only implementation. On failure:

1. If a fresh cache entry exists, it's served (this is the common case —
   failures are rare and the TTL is short).
2. If not, a longer-lived "stale" copy (kept for 30× the TTL) is served if
   present.
3. Only if neither exists does the endpoint return `503` with a clear error
   message — never a raw 500 or an unhandled crash.

This was verified live during development: the very first call to a brand
new disaster's `/reports` endpoint hit the random failure with no cache
available yet, and correctly returned a `503` instead of crashing the
process.

### Real-time updates

Socket.IO was chosen over raw WebSockets/SSE for the batteries-included
client reconnection handling and because it made the demo (`public/socket-test.html`) trivial to
wire up. Events (`disaster_created`, `disaster_updated`, `disaster_deleted`)
are emitted only **after** the corresponding database write succeeds, so
clients never see an event for a change that didn't actually persist.

### Authorization

Two mock roles, enforced at the route/service boundary (not just documented):

| Operation         | admin | contributor |
| ----------------- | :---: | :---------: |
| `GET` disasters   |   ✓   |      ✓      |
| `POST` disaster   |   ✓   |      ✓      |
| `PATCH` disaster  |   ✓   |      ✓      |
| `DELETE` disaster |   ✓   |   ✗ (403)   |
| `GET` resources   |   ✓   |      ✓      |
| `GET` reports     |   ✓   |      ✓      |

`POST /auth/login { "username": "admin" | "contributor" }` issues a signed
JWT for a hardcoded mock user (no password check — intentionally out of
scope, see Trade-offs). All `/disasters*` routes require a valid bearer
token; delete additionally requires the `admin` role. This is tested
directly (see [Testing](#testing)).

## Testing

Four required categories, all covered:

| #   | Category                       | Test                                                                                                                           |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | API endpoint                   | `POST /disasters` returns `201` and resolves location                                                                          |
| 2   | Validation                     | `POST /disasters` with empty title returns `400`                                                                               |
| 3   | Business rule / authorization  | `DELETE /disasters/:id` as `contributor` returns `403`; as `admin` returns `204`                                               |
| 4   | External integration + caching | `GET /disasters/:id/reports` calls the mock service exactly once across two consecutive requests (second is served from cache) |

Bonus coverage: the Haversine geospatial query is tested directly (results
within radius, sorted by distance, a known far-away seed excluded, and
invalid radius rejected with `400`).

Run with `npm test`. These are integration tests against a real
Postgres/Redis instance rather than mocks, which matches how the app
actually behaves (including the ~10% random failure path in the reports
test, which is real, not simulated in-test).

## Trade-offs

Explicitly simplified or left incomplete, given the 36-hour (and in
practice much less) time budget:

- **No PostGIS.** Haversine-in-SQL instead of `ST_DWithin` + GiST index.
  Correct results, weaker performance at scale. See
  [Geospatial search](#geospatial-search).
- **Synchronous geocoding.** Runs inline during `POST /disasters`. A
  production system would push this to a background job/queue so a slow or
  down geocoder never blocks disaster creation — the assignment explicitly
  calls this pattern out as a bonus option, and it's the first thing I'd add
  next.
- **No password auth.** Login just checks the username against a hardcoded
  list of mock users and issues a JWT. No hashing, no real user store. The
  assignment explicitly says a production-grade auth system isn't required.
- **Reports are not persisted.** They're fetched, normalized, cached, and
  returned — never written to Postgres. This matches "avoid unnecessary
  repeated API calls" without conflating a cache with a system of record.
- **No frontend.** Swagger UI, the Postman collection, and a minimal
  Socket.IO test page cover functional demonstration, as explicitly allowed.
- **Single geocoder fallback table.** ~10 known cities/boroughs are
  hardcoded for the mock geocoder. Anything not matched gets `null`
  coordinates rather than an error, so disaster creation never hard-fails on
  location resolution.
- **No rate limiting / request throttling** on the API itself — out of
  scope for a 36-hour backend exercise, but would matter in production
  given the external dependencies involved.

## AI Usage

- **Tool used:** Claude (Anthropic).
- **What it helped with:** scaffolding the initial project structure and
  boilerplate (Express app wiring, Docker Compose, Postman collection JSON,
  OpenAPI YAML), and drafting this README.
- **What was manually implemented/modified:** all logic was reviewed,
  run, and adjusted against a live Postgres/Redis instance during
  development — including catching and fixing the initial version of the
  reports cache flow, verifying the Haversine query against seeded
  coordinates, and confirming the authorization rules and failure-handling
  path with real requests (not just reading the code). The exact behaviors
  described in this README (e.g. the 503-on-empty-cache case) were observed
  running, not assumed.

## API Reference

Full interactive docs: `GET /api-docs` (Swagger UI) once the server is
running. Summary:

```
POST   /auth/login              { "username": "admin" | "contributor" }

POST   /disasters                (admin, contributor)
GET    /disasters                ?tag=&status=
GET    /disasters/:id
PATCH  /disasters/:id            (admin, contributor)
DELETE /disasters/:id            (admin only)

GET    /disasters/:id/resources  ?lat=&lng=&radius=   (km, default 10)
GET    /disasters/:id/reports

GET    /health
```

All `/disasters*` routes require `Authorization: Bearer <token>`.
