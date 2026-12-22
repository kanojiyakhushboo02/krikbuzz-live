# Krikbuzz Live

Krikbuzz Live is a full-stack cricket match centre: a MongoDB-backed demo match, a backend simulator, ball-by-ball WebSocket delivery/replay, over-runs predictions, a leaderboard, fan chat, and match-grounded AI features.

## What is included

- React, Vite, Tailwind CSS, React Router, Axios, and Lucide UI.
- Express REST API, Mongoose models, JWT authentication, bcrypt password hashing, and role-based admin controls.
- The always-on demo match has the public ID `demo`; deliveries are persisted and have an increasing sequence.
- Native `ws` endpoint `/ws?matchId=demo&since=<seq>` replays missed balls and then streams new ones.
- Backend-enforced prediction windows and scoring, ranked leaderboard, rate-limited moderated chat.
- Optional Google Gemini commentary and chat moderation. Ask Match uses deterministic calculations over stored match facts; the live score does not wait on AI commentary.

## Project layout

```text
backend/
  src/
    models/          Mongoose schemas
    routes/          Authentication, match, and admin REST routes
    middleware/      Authentication, authorization, and rate limits
    services/        Simulator, scoreboard, AI, chat moderation, WebSocket fan-out
    app.js
    server.js
  test/               Node test-runner unit tests
  scripts/            WebSocket load-test client
frontend/
  src/
    components/       Shared layout and UI components
    context/          Authentication state
    hooks/            REST resources and reconnecting match socket
    pages/            Landing, auth, match, prediction, leaderboard, chat, AI, admin
    lib/api.js        Axios and WebSocket URL configuration
package.json          Root convenience scripts
```

## Prerequisites and installation

- Node.js 20.19 or newer and npm.
- MongoDB locally or a MongoDB Atlas database.
- Optional Gemini API credentials for provider-backed AI responses.

Install dependencies from the project root:

```powershell
npm --prefix backend install
npm --prefix frontend install
```

Copy the examples, then edit the local files:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Never commit `.env` files. `.gitignore` excludes them.

## Environment variables

Backend configuration is in `backend/.env.example`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | API and WebSocket port (default `4000`) |
| `MONGODB_URI` | Yes | Mongo connection string |
| `JWT_SECRET` | Yes | At least 32 random characters; signs access tokens |
| `ADMIN_EMAIL` | Optional | Email for secure one-time initial admin provisioning |
| `ADMIN_PASSWORD` | Optional | Initial admin password; keep it private |
| `GEMINI_API_KEY` | Optional | Google Gen AI key for AI features |
| `CORS_ORIGIN` | No | Allowed frontend origin(s), comma-separated |
| `SIMULATOR_ENABLED` | No | Enables the automatic demo simulator |
| `SIMULATOR_INTERVAL_MS` | No | Simulator interval; capped at the required 3-second maximum |
| `ADMIN_BOOTSTRAP_TOKEN` | Optional | Separate token for one-time admin provisioning |
| `MODERATION_ENABLED` | No | Enables required provider-backed chat moderation |
| `MODERATION_TIMEOUT_MS` | No | Chat moderation provider timeout |

The frontend reads `VITE_API_URL` and `VITE_WS_URL` from `frontend/.env.example`. The local defaults are `http://localhost:4000` and `ws://localhost:4000`.

## MongoDB setup

### Local MongoDB

Install MongoDB Community Server and ensure its service is running. The example URI is:

```text
mongodb://127.0.0.1:27017/krikbuzz_live
```

The server creates the required indexes and seeds the `demo` match on startup. It does not need a separate SQL migration.

### MongoDB Atlas

Create a database and database user in Atlas, restrict network access to the backend host, and set `MONGODB_URI` to the provided `mongodb+srv://...` connection string. Do not put database credentials in frontend variables.

## Run the application

Start each process in a separate terminal from the project root:

```powershell
npm run dev:backend
npm run dev:frontend
```

Open the Vite URL (normally `http://localhost:5173`). Check server readiness at `http://localhost:4000/api/health`.

The backend needs MongoDB for persistent match data. If Gemini is not configured, AI-generated features may use the documented safe fallback or refusal behavior; no provider-backed AI claim should be made without a configured key.

## Authentication and admin account

Signup creates a `fan` account; clients cannot choose a role. Passwords are hashed with bcrypt and never included in API responses. Login and signup return a JWT for `Authorization: Bearer <token>`. Protected endpoints validate the token on the server.

To provision an initial administrator, configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the backend before its first startup, or use the one-time `/api/admin/provision` endpoint with `ADMIN_BOOTSTRAP_TOKEN`. Do not expose admin provisioning credentials publicly or put them in the frontend. The web client hides admin navigation from fans, but the backend is the source of authorization.

## REST API

All paths below are relative to `/api`.

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | Returns `{"status":"ok"}` when ready |
| POST | `/auth/signup` | Public | Creates a fan account from `{ "name", "email", "password" }` |
| POST | `/auth/login` | Public | Authenticates with `{ "email", "password" }` |
| GET | `/auth/me` | Bearer token | Returns the authenticated user's public profile |
| GET | `/matches` | Public | Lists available matches, including `matchId: "demo"` |
| GET | `/matches/:id/balls?since=100` | Public | Returns balls with larger sequence values in ascending order |
| GET | `/matches/:id` | Public | Match details, derived scoreboard, and recent events |
| GET/POST | `/matches/:id/predictions` | Fan | Read or submit predictions for the current over |
| GET | `/matches/:id/leaderboard` | Public | Ranked points, prediction counts, correct counts, and accuracy |
| GET | `/matches/:id/chat` | Public | Reads approved messages for that match only |
| POST | `/matches/:id/chat` | Bearer token | Submit `{ "text": "What a shot!" }`; moderation and rate limits apply |
| POST | `/matches/:id/ask` | Bearer token | Submit `{ "question": "Who is the top scorer?" }` |
| POST | `/matches/:id/simulate` | Admin | Admin-only simulator action/control |
| POST | `/admin/provision` | Bootstrap token | One-time admin account creation |

Protected endpoint requests use:

```http
Authorization: Bearer <JWT>
Content-Type: application/json
```

Prediction buckets are `0-5`, `6-10`, and `11+`. The server allows one prediction per user, match, innings, and over; it closes the window once the over begins. Exact-bucket predictions earn 10 points, an adjacent bucket earns 3, and other guesses earn 0. Points are calculated and persisted by the backend.

Chat permits at most 5 messages per user in 10 seconds. Obvious abusive messages and AI-moderated unsafe messages are rejected with HTTP 422 and are never broadcast. Rate-limit responses use HTTP 429. Safe messages require a Gemini moderation verdict; if moderation is disabled, unconfigured, or unavailable, the request fails closed with HTTP 503.

Ask Match supports a bounded set of questions answered from stored delivery and scoreboard facts. Unsupported questions return the exact refusal text; the Ask Match response does not use a language model.

## WebSocket protocol

The required endpoint is:

```text
ws://localhost:4000/ws?matchId=demo&since=100
```

Use `wss://` for a deployed HTTPS backend. A ball event follows this shape:

```json
{
  "type": "ball",
  "seq": 101,
  "matchId": "demo",
  "innings": 1,
  "over": 10,
  "ball": 2,
  "runs": 4,
  "wicket": false,
  "isLegal": true,
  "score": {
    "runs": 125,
    "wickets": 3,
    "overs": "10.2",
    "runRate": 12.09
  }
}
```

Persist the last processed sequence and reconnect with it in `since`. The server subscribes to live events before reading history, buffers events during replay, sends history in ascending order, and de-duplicates overlap before switching to live delivery. The browser ignores duplicate sequences as an additional safeguard. Commentary and chat use separate event types.

## Testing

Run backend unit tests and the frontend production build:

```powershell
npm run test:backend
npm run build
```

To exercise the 50-client WebSocket script, first run the backend with a configured database, then use:

```powershell
npm --prefix backend run load -- ws://localhost:4000/ws?matchId=demo&since=0 50
```

The script waits for replay to complete and a new live ball, then reports time-to-first-client and fan-out spread. Record its output with the actual test environment; local results do not prove a hosted deployment or a one-second delivery target.

## Deployment

### Backend and database

1. Create a MongoDB Atlas database and restrict access to the backend provider.
2. Deploy `backend/` to a persistent Node.js hosting service with WebSocket support.
3. Configure `MONGODB_URI`, `JWT_SECRET`, admin bootstrap values (if needed), CORS origin, and optional `GEMINI_API_KEY`.
4. Ensure the provider does not suspend the backend process; the simulator must continue running.
5. Test `GET /api/health`, auth, match replay, and WSS against the hosted backend.

### Frontend

1. Deploy `frontend/` to Vercel.
2. Set `VITE_API_URL` to the backend HTTPS origin and `VITE_WS_URL` to its WSS origin.
3. Allow the deployed frontend origin in backend CORS settings.
4. Verify all authenticated API calls and live events against the deployment.

This repository has not been deployed publicly. Configure hosting credentials and verify the live URLs before describing it as deployed.

## Scaling and known limitations

The simulator uses a MongoDB lease to coordinate automatic demo advancement, but the live event fan-out is single-process. A multi-instance WebSocket deployment requires shared event distribution (for example Redis Pub/Sub), backpressure controls, load balancing with connection affinity, and capacity testing; 100,000 concurrent connections are not supported by this implementation. The simulator is generated data, not an external live cricket feed. Gemini commentary and moderation depend on API availability; moderation fails closed when unavailable.

For a source-by-source technical walkthrough and evaluator Q&A, see [WALKTHROUGH.md](./WALKTHROUGH.md).
