# QueueLess: real-time virtual queues for clinics, salons and service counters

> Nobody should spend an hour standing in a waiting room.

**Live demo:** https://queueless-xhrl.onrender.com · Demo logins are one click away on the login page.

QueueLess replaces the physical line with a virtual one. A customer scans a QR code at the door, picks a service and gets a ticket on their phone, with **no app and no sign-up**. They see their position and estimated wait update live, and their phone buzzes the moment staff call them. Staff run the line from a one-tap console that is safe to use from several desks at once. Owners get analytics on wait times, no-shows and peak hours so they can plan staffing.

| Customer (phone) | Staff console | Owner analytics |
| --- | --- | --- |
| Join by QR, live position, ETA, buzz when called, cancel | Call next, start, done, no-show, re-queue, walk-ins | Avg & p90 wait, no-show rate, daily trend, weekday × hour heatmap |

There is also a full-screen **"Now serving" TV board** (`/display/:queueId`) for the waiting area.

---

## Why this project

It's a real problem with real constraints, and each one forced a specific engineering decision:

| Problem | Solution |
| --- | --- |
| Two receptionists press "Call next" at the same moment | Atomic `findOneAndUpdate` with a sort, so a ticket can never be handed out twice (covered by a concurrency test) |
| Customers must not need an account | Each ticket gets a random **capability token**. Only its holder can view or cancel it, over REST or the socket |
| Wait estimates must be honest | Rolling average of the last 20 real service times per queue, falling back to a configured default |
| Many businesses on one deployment | Every query is scoped by `business` from the JWT, with tests proving one tenant can't reach another |
| Stolen refresh tokens | Refresh tokens are hashed, **rotated on every use**, and grouped into families. Replaying an old token revokes the whole family |
| A live demo link must look alive | A demo simulator keeps customers arriving and being served, and the demo data rebuilds itself nightly |

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS v4, Recharts, Socket.io client
- **Backend:** Node.js 22, Express 5, TypeScript, Mongoose 9, Socket.io, Zod, JWT, bcrypt, Pino
- **Database:** MongoDB (Atlas in production), with compound and TTL indexes and `$facet` aggregation pipelines
- **Quality:** Vitest + Supertest integration tests on a real MongoDB, ESLint, strict TypeScript
- **DevOps:** Docker multi-stage image, docker-compose, GitHub Actions CI (lint → typecheck → test → build → Docker build), Render Blueprint (infrastructure as code)

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    C[Customer phone<br/>/b/:slug, /t/:id]
    S[Staff / Owner dashboard]
    D[TV display]
  end
  subgraph Render[Render web service: one Node process]
    API[Express REST API<br/>Zod · JWT · RBAC · rate limits]
    WS[Socket.io<br/>rooms: business / queue / ticket]
    SPA[Static React build]
  end
  DB[(MongoDB Atlas)]
  C & S & D -- HTTPS --> API
  C & S & D <-- WebSocket --> WS
  API --> DB
  API -- "emit queue:changed / ticket:changed" --> WS
  SPA -.served by.- API
```

**Real-time design.** Sockets only carry "something changed" signals. Clients then refetch over REST through React Query. That keeps one source of truth, makes reconnects trivial (refetch and you're correct again) and means the socket layer never leaks data the REST layer wouldn't. Rooms are authorised: staff join with their JWT, and customers join with their ticket token.

**Single deployable.** In production Express also serves the built React app, so there is one URL, no CORS, and the refresh cookie stays first-party (`httpOnly`, `secure`, `sameSite=lax`, scoped to `/api/auth`).

### Ticket state machine

```mermaid
stateDiagram-v2
  [*] --> waiting: join / walk-in
  waiting --> called: call next
  waiting --> cancelled: customer leaves
  waiting --> no_show
  called --> serving: start
  called --> waiting: put back in line
  called --> no_show
  serving --> done
  no_show --> waiting: re-queue
```

Invalid transitions return `409 Conflict`.

## Security checklist

- Access token kept in memory only (never in `localStorage`); refresh token in an `httpOnly` cookie
- Refresh token rotation with reuse detection; tokens stored as SHA-256 hashes; TTL index cleans them up
- Role-based access (`owner`, `staff`) plus tenant isolation on every query
- Zod validation on every body, param and query (blocks NoSQL operator injection like `{"$gt": ""}`)
- Helmet with a strict Content-Security-Policy; rate limits on the API, auth and public joins
- Same error for unknown email and wrong password (no account enumeration)
- Refuses to boot in production with default secrets; graceful shutdown on `SIGTERM`

## API overview

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | public | Create business + owner |
| POST | `/api/auth/login` · `/refresh` · `/logout` | public | Session management |
| GET | `/api/auth/me` | auth | Current user + business |
| GET/POST | `/api/queues` | auth / owner | List or create queues |
| GET/PATCH/DELETE | `/api/queues/:id` | auth / owner | Console data, settings, open/close |
| POST | `/api/queues/:id/call-next` | staff | Atomically call the next customer |
| POST | `/api/queues/:id/walk-in` | staff | Add a customer without a phone |
| PATCH | `/api/tickets/:id/status` | staff | Move a ticket through the state machine |
| GET | `/api/public/businesses/:slug` | public | Business page with live queue stats |
| POST | `/api/public/queues/:id/join` | public | Get a ticket + access token |
| GET | `/api/public/tickets/:id?token=` | ticket holder | Position, ETA, status |
| POST | `/api/public/tickets/:id/cancel?token=` | ticket holder | Leave the queue |
| GET/POST/PATCH | `/api/team` | owner | Manage staff accounts |
| GET | `/api/analytics?days=&tz=` | owner | KPIs, trends, heatmap, per-queue stats |
| GET | `/api/health` | public | Liveness + DB check (used by Render & Docker) |

## Run it locally

```bash
# Option A: Docker (MongoDB included)
docker compose up --build            # http://localhost:4000

# Option B: Node 22 + a MongoDB you already have
npm install
cp server/.env.example server/.env    # set MONGODB_URI
npm run dev                           # API :4000 + Vite :5173 with hot reload
```

With `SEED_DEMO=true` the demo clinic is created on first boot. Log in with `owner@demo.queueless.app` or `staff@demo.queueless.app`, password `Demo@12345`.

## Tests

```bash
MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm test   # or leave it unset to use an in-memory MongoDB
```

20 integration tests cover the auth flow and token-reuse detection, FIFO ordering, concurrent "call next", the state machine, role and tenant isolation, injection-shaped input, analytics aggregation, and live Socket.io events.

## Deploy (free tier)

1. **MongoDB Atlas:** create a free M0 cluster, add a database user, allow network access from `0.0.0.0/0`, and copy the connection string (add `/queueless` before the `?`).
2. **Render:** New → **Blueprint** → select this repo. Render reads `render.yaml`, generates the JWT secrets and asks only for `MONGODB_URI`.
3. Every push to `main` runs CI on GitHub Actions and auto-deploys on Render. The health check at `/api/health` gates each rollout.

> Render's free plan sleeps after 15 minutes without traffic, so the first visit can take about 30 to 60 seconds to wake up.

## Project structure

```
server/src
  config/      env validation (Zod), logger, db
  models/      Business, User, Queue, Ticket, RefreshToken
  services/    queue logic (ETA, atomic call-next, state machine), analytics, tokens
  routes/      auth, queues, tickets, public, team, analytics
  sockets/     Socket.io rooms + emit helpers
  demo/        seed data + live demo simulator
server/tests   Vitest + Supertest integration tests
client/src
  pages/       landing, auth, dashboard (queues, console, analytics, team, QR), public (business, ticket, TV)
  lib/         axios client with silent refresh, socket hook, formatting
```
