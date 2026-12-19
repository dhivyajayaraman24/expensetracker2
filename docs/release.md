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

## Google Owner Session Rollout

Complete these gates before enabling the release for real use:

1. Register the Google OAuth client for the production HTTPS origin and the
   exact callback path `/auth/google/callback`. Keep `/api/auth/google/start`
   and `/auth/google/start` on the same origin; the React app must never call
   Google APIs directly.
2. Confirm the configured HTTPS callback also works from the supported local
   HTTPS test origin used for desktop browser verification.
3. Owner and operator must approve the verified Google subject identifier that
   is allowed to open the tracker. Approval must use the provider subject, not
   an email address.
4. Record the positive fixed session duration selected for the release. This is
   an in-memory browser-page session only; session state must not be persisted
   in browser storage and the browser must return to signed-out mode when the
   duration expires, the page is restored after expiry, or sign-out is chosen.
5. Document the authorized replacement procedure before rollout. Replacing the
   approved subject requires owner approval, operator configuration change,
   provider-log review, and a successful approved-account smoke test. Existing
   expense records are not associated with the Google subject, so replacement
   must not clear or rewrite the browser database.
6. Confirm operators understand that every new tracker session depends on
   Google availability and that signing out in one tab is intended to notify
   other open tracker tabs. Direct profile access remains limited to the
   protected slot until FEAT-001 mounts the real expense UI.

Audit provider configuration and provider logs as release evidence outside the
Gherkin scenario set. Do not capture real OAuth client secrets, ID tokens,
access tokens, refresh tokens, or production account credentials in samples,
fixtures, screenshots, validation reports, or frontend configuration.

## Desktop Browser Verification

Use sample-only expense records and both the approved owner account and an
alternative unapproved Google test account. Run the checks in current desktop
Chrome, Firefox, and Safari:

1. Approved account can complete Google sign-in and reach the protected tracker
   slot on the intended device before the tracker is used for real records.
2. Alternative account is denied and remains on the signed-out gate with retry
   available.
3. Popup cancellation, blocked popup, backend failure, and retry return to the
   signed-out gate without persisting a session or frontend tokens.
4. Sign-out returns the current tab to signed-out mode and notifies another open
   tracker tab when the browser supports same-origin broadcast channels.
5. Session expiry returns to signed-out mode while the page is open and after a
   full browser quit followed by session restore.
6. Browser storage remains free of Google tokens or session objects after
   success, denial, cancellation, failure, sign-out, and expiry.
7. Expense records remain local after a full browser quit and restart with
   restoration, are removed only by clearing site data, and do not appear in a
   different browser.
8. Network inspection during load, Google sign-in, saving, list viewing,
   sign-out, expiry, and restore shows no expense date, amount, or description
   fields and no expense API endpoint.
9. Expense descriptions render as literal text, including sample text that
   contains angle brackets.

Record the detailed browser, privacy, and 1,000-record local performance
evidence in `docs/expense-verification.md`. The 1,000-record check must use the
local production build, current desktop Chrome, Firefox, and Safari, browser
versions, hardware details, and a submit-to-committed-row target of no more
than one second per browser.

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
- Expense configuration: record owner confirmation of fixed currency code and
  display precision. The current release configuration is `CAD` with display
  precision `2`; stored decimal strings must remain exact and must not be
  silently rounded.
- Sample data: confirm there are no production sample imports, prototype
  migrations, startup seed records, or preview sample records enabled for the
  expense flow.
- Immutability and storage warning: demonstrate that saved expenses have no
  edit or delete controls and that the browser-local storage warning is visible
  before real use.
- KPI-001 manual plan: owner counts missed expenses from receipts and bank
  records against the previous tracking records for the two weeks before
  launch, then against this tracker for the first two weeks after launch,
  targeting fewer missed expenses. Do not add KPI instrumentation.

Do not report an uptime percentage or alert response SLA for this release.
Expense logging, browser telemetry, production password login, and account
database behavior are outside this task.
