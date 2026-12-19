# Expense Verification Evidence

This document records release evidence that is intentionally outside the
Gherkin scenario set. Use only sample expense data until the release is
approved for real owner use.

## Automated Boundary Coverage

Jest coverage for TASK-004 AC-006 is in:

- `frontend/src/expenses/expenseValidation.test.js`
- `frontend/src/expenses/expenseRepository.test.js`
- `frontend/src/expenses/ExpenseWorkspace.test.jsx`

The tests cover calendar edge cases, whitespace, missing fields, invalid
fields, decimal validity, exact precision, loading and empty states, local
read/write persistence, transaction completion versus request success, write
abort, repeat submission blocking, retained draft values during an active
mounted session, session-end remount reset, and ignored late read/save results
across sign-out and new sign-in.

## Manual Browser Matrix

Run these checks on the current desktop versions of Chrome, Firefox, and
Safari. Record browser version, operating system, hardware model, CPU, memory,
tester, date, production-build commit, and local production URL.

Use this sample data set:

| Date | Amount | Description |
| --- | ---: | --- |
| 2026-12-18 | 12.50 | Train fare |
| 2026-12-17 | 4.2500 | Coffee refill |
| 2024-02-29 | 99.999 | Leap-day sample |
| 2026-12-16 | 1.20 | `<strong>Literal text</strong>` |

For each browser, capture evidence for:

1. Approved Google sign-in opens the tracker and sign-out returns to the
   signed-out gate.
2. Full browser quit and restart with session restore returns to signed-out
   mode while the IndexedDB expense records remain intact after signing in
   again.
3. Fixed session expiry returns to signed-out mode while records remain in
   browser storage for the next approved session.
4. Clearing site data removes local expense records and returns the tracker to
   empty state after the next approved sign-in.
5. A different browser starts with an empty local expense database.
6. Descriptions render as literal text; no sample description is interpreted as
   HTML.

## Privacy And Network Inspection

For each browser, inspect the network panel during initial load, Google
sign-in, saving an expense, viewing the list, sign-out, expiry, and a page
restore. Record screenshots or HAR exports that contain no production secrets.

Expected privacy evidence:

- Expense date, amount, and description fields do not appear in any network
  request or response.
- The expense flow makes no expense API request; there are no `/api/expense`,
  `/api/expenses`, or equivalent expense endpoints.
- Google sign-in uses only the same-origin start/callback flow.
- No Google tokens, session objects, or expense records are present in
  `localStorage` or `sessionStorage`.
- IndexedDB contains expense records only in the local browser database.

## 1,000-Record Local Performance Check

Use the local production build only. Seed 1,000 sample IndexedDB expenses
through browser automation or a temporary console snippet in the test browser;
do not commit seed code or import sample data into production source. Then add
one new expense through the UI and measure from submit click to committed row
visible in the list.

Record one row per browser:

| Browser | Version | OS | Hardware | Existing local records | Submit-to-row time | Pass <= 1s | Evidence |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| Chrome |  |  |  | 1,000 |  |  |  |
| Firefox |  |  |  | 1,000 |  |  |  |
| Safari |  |  |  | 1,000 |  |  |  |

## Release Checklist Evidence

Before release, attach evidence for:

- Owner-confirmed currency code and display precision. The current release
  configuration is `CAD` with display precision `2`; exact stored amounts must
  remain unchanged and must not be silently rounded.
- No sample expense imports, seeded samples, or prototype migrations are
  present in production source, runtime startup, or release configuration.
- Saved entries are immutable in the UI: no edit or delete controls are shown.
- The storage warning is visible before real use and explains that records are
  local to the current browser/site data.
- There is no KPI instrumentation in the app.

## KPI-001 Manual Plan

The owner measures KPI-001 manually without product instrumentation:

1. For the two weeks before launch, count missed expenses by comparing receipts
   and bank records against the owner's existing tracking records.
2. For the first two weeks after launch, count missed expenses by comparing the
   same receipt and bank sources against this tracker.
3. Record both counts in the release notes and target fewer missed expenses
   after launch.
4. Do not add analytics, telemetry, event tracking, or server collection for
   this KPI.
