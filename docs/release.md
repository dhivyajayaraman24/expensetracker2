# Release Verification

This release is designed for one-origin managed HTTPS delivery: the provider
runs FastAPI as the public service and serves the React production build from
`frontend/dist` through the same origin. The canonical production origin and
alert recipient are operator-provided settings and should stay stable across
releases.

## Local Sample-Only Verification

1. Install frontend dependencies in `frontend/` and backend dependencies in
   `backend/`.
2. For disposable preview access only, set `SEED_INITIAL_LOGIN=true`,
   `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_ADMIN_ROLE`, then run
   `python -m api.seed_demo_access` from `backend/`. Set
   `PREVIEW_ACCESS_ENABLED=true` to mount `/api/preview/*` routes in a
   non-production backend, and set `SHOW_LOGIN_CREDENTIALS=true` only when the
   preview UI should display the configured values.
3. Start FastAPI from `backend/` with `api.main:app`.
4. Start the Vite preview process from `frontend/`; relative `/api` requests
   proxy to `VITE_API_PROXY_TARGET` or `http://127.0.0.1:8000`.
5. Confirm `GET /api/health` returns `{"status":"ok"}`.
6. Build the React client and confirm FastAPI serves `GET /`, matching
   `/assets/{asset}` files, and `404` for an unknown asset.

Google authentication requires server-only `GOOGLE_AUTH_*` settings for the
authorization, token, JWKS, issuer, client, callback, app origin, approved
subject, and positive session duration values. The callback is
`/auth/google/callback`; frontend code should initiate only the relative
`/api/auth/google/start` route or its `/auth/google/start` alias. The adapter
uses process-local, short-lived state transactions, so deploy this release with
one backend process unless that store is replaced with shared infrastructure.
Provider tokens are discarded after ID token verification and are never
returned to browser code.

If `DATABASE_URL` is set, preview seeding uses that PostgreSQL database and
fails with a nonzero result if the connection or permissions are invalid. If
`DATABASE_URL` is unset, the preview harness uses a local SQLite file ignored
by git. Do not enable preview seeding or preview routes in production, do not
store SQLite data as production state, and do not copy preview secrets into
frontend source, browser storage, `VITE_*` variables, or production manifests.

## Production Provider Checks

Capture these checks separately for each production release:

- Production HTTPS response: record the status and response body for `GET /`.
- Provider reachability: record the provider-native health or reachability
  result for the stable canonical origin.
- Alert delivery: trigger the provider test notification or a failing test URL
  and record that the configured recipient received the alert.

Do not report an uptime percentage or alert response SLA for this release.
Expense logging, browser telemetry, production password login, and account
database behavior are outside this task.
