# Krikbuzz Live frontend

Responsive React, Vite, and Tailwind client for the Krikbuzz Live match centre.

## Run locally

From the project root:

```powershell
npm --prefix frontend install
npm run dev:frontend
```

By default the client calls `http://localhost:4000`. Copy `.env.example` to `.env` to override `VITE_API_URL` or `VITE_WS_URL` for another deployment.

## Integration contract

The API client in `src/lib/api.js` uses Axios and prefixes requests with `/api`. Authenticated requests attach the JWT as a bearer token. The current session token is stored in browser local storage; the backend remains responsible for authorization and role checks.

The pages use:

- `POST /api/auth/signup`, `POST /api/auth/login`, and `GET /api/auth/me`
- `GET /api/matches` and `GET /api/matches/demo/balls?since=<sequence>`
- `POST /api/matches/demo/predictions`
- `GET /api/matches/demo/leaderboard`
- `GET/POST /api/matches/demo/chat`
- `POST /api/matches/demo/ask`
- `POST /api/matches/demo/simulate` (admin only)

The live socket connects to `/ws?matchId=demo&since=<last-sequence>`. `src/hooks/useMatchSocket.js` reconnects with exponential backoff and filters duplicate ball events. The match centre displays stored match/ball data and applies live score events without page refresh.

## Build

```powershell
npm --prefix frontend run build
```

The frontend requires the backend and MongoDB for live data, authentication, and match actions. No static sample score is presented as live data.
