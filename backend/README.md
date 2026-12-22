# Krikbuzz Live backend

Node.js 20.19+, Express, MongoDB/Mongoose, and `ws` API. Copy `.env.example` to `.env`, set a random `JWT_SECRET` of at least 32 characters and `MONGODB_URI`, then run `npm install` and `npm start`. Configure `ADMIN_BOOTSTRAP_TOKEN` for one-time admin provisioning or set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to seed an initial admin.

The public demo match identifier is `demo`. The simulator creates it on startup when absent and cycles it after completion. Each innings ends after 20 overs (120 legal balls) or 10 wickets. The simulator interval defaults to 2.5 seconds and is clamped to at most 3 seconds. A MongoDB lease prevents multiple app workers from normally advancing the demo simultaneously; live WebSocket fan-out is still process-local. Set `SIMULATOR_ENABLED=false` to disable automatic delivery generation.

## API

- `GET /api/health` returns exactly `{ "status": "ok" }`; `GET /health` reports database readiness.
- `POST /api/auth/signup` accepts `{ "name", "email", "password" }`, creates a fan account, and returns a bearer token. Existing `/api/auth/register` and `/api/auth/login` remain available. `GET /api/auth/me` requires a bearer token and returns `{ "user": { "id", "name", "email", "role" } }`.
- `POST /api/admin/provision` uses `X-Admin-Bootstrap-Token` for initial admin creation. Admin routes remain under `/api/admin`.
- `GET /api/matches/demo` returns match details and a scoreboard derived from stored balls. It includes batter/bowler figures, strike rates, bowling economy, extras, overs, and run rate. `GET /api/matches/demo/balls?since=<seq>` returns persisted balls in ascending sequence order.
- `GET /api/matches/demo/predictions` and `POST /api/matches/demo/predictions` require a fan token. Submission accepts `{ "innings": 1, "over": 1, "bucket": "6-10" }`; valid buckets are `0-5`, `6-10`, and `11+`. One prediction per user/over/cycle is accepted until that over begins; exact bucket earns 10 points and an adjacent bucket earns 3. Other predictions earn 0. Over points are finalized when the over ends; the leaderboard aggregates points across demo cycles.
- `POST /api/matches/demo/ask` requires authentication and accepts `{ "question": "What is the score?" }`. Answers use supported, deterministic calculations over stored match facts and return the exact refusal for unsupported or unavailable information; Ask Match does not call Gemini.
- `POST /api/matches/demo/simulate` requires an admin bearer token. Actions: `{ "action": "pause" }`, `{ "action": "resume" }`, `{ "action": "step" }`, or `{ "action": "simulate", "count": 3 }`. A single controlled delivery can be supplied as `{ "action": "step", "delivery": { "runs": 0, "extras": 1, "extraType": "wide" } }`.
- `GET /api/matches/demo/admin` requires an admin bearer token and returns `{ "matchId", "simulator": { "status", "enabled", "paused", "intervalMs" }, "connectedClients", "matchStats", "recentBalls" }`.
- `GET/POST /api/matches/demo/chat` persists and lists messages; posting accepts `{ "text": "..." }` and permits 5 posts per 10 seconds per user. Safe messages require a Gemini moderation verdict; obvious abuse is rejected locally. Provider failure, missing credentials, or `MODERATION_ENABLED=false` fails closed with HTTP 503.
- `ws://host:port/ws?matchId=demo&since=<seq>` replays balls and then streams flat ball events (`type`, `matchId`, `seq`, score, and delivery fields) plus live commentary/chat. Subscription is attached before replay retrieval and duplicate ball sequences are suppressed. In-memory fanout is single-process; multi-instance deployments need a shared event broker.

Google Gen AI commentary is optional: configure `GEMINI_API_KEY` and `GOOGLE_GENAI_MODEL`. `GOOGLE_GENAI_API_KEY` remains a supported legacy alias, with `GEMINI_API_KEY` taking precedence. Flat ball events are broadcast with deterministic fallback commentary before optional AI work begins. AI failures retain the fallback. Match details and ball events include a centralized scoreboard derived from stored balls: named batter/bowler figures, strike rates, bowling economy, extras, overs, and run rate.

## Validation

Run `npm test` for unit tests. With the simulator running, `npm run load -- ws://localhost:4000/ws?matchId=demo&since=0 50` opens 50 WebSocket clients, waits for replay completion and a new live ball, then reports event time-to-first-client and client fan-out spread. MongoDB-backed behavior and this 50-client check require a live configured database/server; unit tests do not imply either was exercised.
