# Architecture Requirements Document (ARD)

## Document Metadata

- **Product/Application:** Simple Expense Tracker
- **Version:** 1.1

---

## 1. Architecture Summary

One managed HTTPS service runs FastAPI and serves the React app. The owner signs in with one pre-approved Google account before recording or viewing expenses in React. IndexedDB is the sole system of record. FastAPI serves the application files and verifies Google sign-in but never receives expense data. The release supports one owner on one device in one browser and is verified on current desktop Chrome, Firefox, and Safari.

## 2. Architecture Drivers

- **PRD-FR-001** — Let the signed-in owner save and display expenses with a valid date, a positive amount in one business currency, and a non-blank short description. Saved entries cannot be edited or deleted through the app.
- **PRD-FR-002** — Allow only the pre-approved Google account to start a session. Require an active session for the expense form and list. Sign-out, a full browser close, and session expiry require a new sign-in without deleting saved expenses.
- **PRD-NFR-001** — Keep records in the browser without uploading them, including during sign-in. Records persist across normal browser restarts; the app warns that clearing site data can remove the list and that there is no recovery. Sign-in does not protect records from direct inspection of the browser profile's saved data.
- **CON-001** — Limit the first release to one owner, one device, one browser, and one business currency.
- **CON-002** — No fixed deadline, budget cap, or special compliance requirement was identified.
- **CON-003** — Limit sign-in to one pre-approved Google account. Saved records still rely on the owner's device and browser-profile protections.

## 3. Architecture Principles

1. Treat the browser database as the only source of expense data; the server delivers the app and verifies sign-in, not the records.
2. Validate before writing and report a save as successful only after the database transaction commits.
3. Reuse established repository and platform patterns where appropriate.
4. Keep presentation, orchestration, domain, integration, and persistence concerns separated.

## 4. System Context

### 4.1 Actors

- **Small-business owner (PERSONA-001)** — Signs in with their pre-approved Google account, uses the React form and expense list in their usual browser profile, and can sign out without deleting records.
- **Release operator** — Deploys the app, configures the approved Google account and sign-in integration, and configures and receives hosting availability alerts.

### 4.2 External Systems

| ID | System | Purpose | Interface | Owner |
|---|---|---|---|---|
| EXT-001 | Owner's desktop browser | Runs React and retains records in the browser profile for the app's origin | HTTPS for app delivery and sign-in; native IndexedDB API for local data access | Browser vendor provides the runtime; business owner controls the device and profile |
| EXT-002 | Managed hosting service; provider TBD (ARC-OQ-001) | Hosts FastAPI, provides HTTPS, and reports service availability | HTTPS for app delivery and sign-in; provider-native metrics and outage alerts for operations | Selected provider operates the service; release operator configures the deployment |
| EXT-003 | Google Identity | Authenticates the owner's pre-approved Google account when starting a new tracker session | OpenID Connect authorization code flow over HTTPS (ARD-API-002) | Google operates the identity provider; release operator configures the tracker client |

Receipts and bank records are used manually to assess KPI-001. The tracker does not integrate with banks or receive receipts.

## 5. Technology Stack

| Layer | Technology | Version/Constraint | Rationale |
|---|---|---|---|
| Frontend | React | Use the repository-supported React stack | Standard frontend technology stack for generated applications. |
| Backend | FastAPI | Use the repository-supported FastAPI stack | Standard backend technology stack for generated applications; serves the built React files and verifies Google sign-in without exposing an expense API. |
| Data | IndexedDB | Browser-provided API; verify on current desktop Chrome, Firefox, and Safari | Provides transactional writes and persistent browser-local storage without a server database. |
| Hosting | One managed HTTPS service | Provider TBD (ARC-OQ-001); requires FastAPI support, HTTPS, and built-in availability metrics and outage alerts | Delivers the app from one origin without a separate frontend deployment or expense backend. |
| Identity | Google OpenID Connect | One pre-approved Google account; server-side verification | Verifies the owner's identity without adding other providers, local passwords, or server-side expense storage. |

## 6. Logical Architecture

### 6.1 Components

#### COMP-001 — React form and expense list

- **Responsibility:** Offer Google sign-in while signed out. During an active session, collect entries, show field errors and save status, render the saved list, and offer sign-out. Explain that records are browser-local and cannot be changed or recovered through the tracker and that sign-in does not protect against direct inspection of browser data. Clear the form, list, and displayed expense data from the UI when the session ends.
- **Inputs:** Session state and sign-in results; owner-entered date, amount, and description; validation, persistence, and read results.
- **Outputs:** Sign-in and sign-out intents, save intents, displayed records, and actionable error messages.
- **Dependencies:** React, COMP-002, COMP-003, COMP-004 for initial delivery, COMP-005, and EXT-001.
- **Repository Area:** `TBD` (ARC-OQ-003).

#### COMP-002 — Expense validation and save orchestration

- **Responsibility:** Require an active session to accept a submission; validate the calendar date, positive amount, and trimmed description; coordinate the append and report its result.
- **Inputs:** Session state, form values, fixed business currency configuration, and the device's local date under PRD assumption ASM-001.
- **Outputs:** Field-specific validation errors, a confirmed save, or a storage error; no submission is accepted while signed out.
- **Dependencies:** COMP-003, COMP-005, and the browser clock.
- **Repository Area:** `TBD` (ARC-OQ-003).

#### COMP-003 — Browser expense repository

- **Responsibility:** Open the app's IndexedDB database and expose list reads and append-only writes to tracker flows that have an active session. Confirm saves after transaction completion. Do not delete records when a session ends.
- **Inputs:** A validated expense to append or a request to read the list.
- **Outputs:** Committed record, saved records, or a database failure.
- **Dependencies:** IndexedDB provided by EXT-001.
- **Repository Area:** `TBD` (ARC-OQ-003).

#### COMP-004 — FastAPI app delivery

- **Responsibility:** Serve the React entry document and bundled assets; expose no expense endpoint.
- **Inputs:** HTTPS requests for the entry document or bundled files.
- **Outputs:** Application files and standard HTTP status responses.
- **Dependencies:** Built React assets and EXT-002.
- **Repository Area:** `TBD` (ARC-OQ-003).

#### COMP-005 — Browser session gate

- **Responsibility:** Start Google sign-in on owner request, accept the verified result only from the matching same-origin sign-in popup, and hold the session and its expiry only in JavaScript memory. Start signed out on a new page load; do not restore access from browser storage or silently start a session with Google. Check expiry before allowing a list read, rendering its result, or accepting a submission, and clear session and expense UI state on expiry or sign-out. Recheck on page resume and discard state on page exit so restored pages do not revive a session. Notify other open tracker tabs of sign-out without sharing a session or expense data.
- **Inputs:** Owner sign-in and sign-out intents, sign-in outcome and expiry from COMP-006, and browser lifecycle events.
- **Outputs:** Active or signed-out state and sign-in errors; no expense data.
- **Dependencies:** COMP-006 and EXT-001.
- **Repository Area:** `TBD` (ARC-OQ-003).

#### COMP-006 — FastAPI Google sign-in

- **Responsibility:** Start the OpenID Connect flow and verify the callback, Google identity, and match against the one approved account. Return only the outcome and, on success, the configured session expiry. Do not retain Google tokens or create a persistent tracker session.
- **Inputs:** Sign-in start and callback requests, Google identity response, approved Google subject, and configured session duration.
- **Outputs:** Authorization redirect and a same-origin callback page that reports the sign-in outcome to the opener; no expense data.
- **Dependencies:** EXT-002, EXT-003, and server-only sign-in configuration.
- **Repository Area:** `TBD` (ARC-OQ-003).

### 6.2 Data Flow

1. The browser retrieves the React app from FastAPI over HTTPS. That request carries no expense data.
2. The tracker opens signed out and does not read or show the saved list or accept submissions. When the owner chooses Google sign-in, the browser opens the sign-in flow and FastAPI verifies the resulting Google identity against the approved account. An unapproved account is reported as not allowed; cancellation or failure leaves the tracker signed out with sign-in available again.
3. On successful sign-in, React starts the in-memory session and reads the saved list from IndexedDB. A storage read error is shown as an error, not an empty list.
4. The owner enters a date, amount, and description. Validation rejects missing or invalid fields without writing a record. The date is compared with the device's local calendar date.
5. For valid input, the app appends the record in an IndexedDB transaction. Once it commits, React displays the new record in the list if the session is still active. If the write fails, the app keeps the form values while the session remains active and reports that the entry was not saved.
6. Sign-out, a full browser close, or expiry ends access through the tracker without deleting saved expenses. Reopening the app on the same origin in the same browser profile reads the retained records only after a new successful sign-in. No part of signing in, saving, or viewing transmits expense data.

## 7. Architecture Decisions

### ARD-DEC-001 — Use IndexedDB as the sole expense database

- **Status:** Accepted
- **Related Requirements:** PRD-FR-001, PRD-NFR-001

**Decision**

Store all saved expenses in an origin-scoped IndexedDB database. Expose only append and read operations to the app. Keep the production origin stable across releases.

**Rationale**

IndexedDB meets the database requirement and supports transactional writes without sending expense data to a server.

**Consequences**

- A completed transaction gives the UI a clear point at which to show success. Browser profiles and origins have separate lists; clearing site data can remove the only copy.

**Alternatives Considered**

- `localStorage` was superseded by the decision to use IndexedDB. A server database would conflict with browser-only persistence.

### ARD-DEC-002 — Serve React and FastAPI from one managed HTTPS origin

- **Status:** Accepted
- **Related Requirements:** PRD-FR-001, PRD-NFR-001, PRD-FR-002

**Decision**

Deploy one managed FastAPI service that serves the built React app and handles the Google sign-in start and callback on a single HTTPS origin. FastAPI does not process expense records.

**Rationale**

One service is sufficient to deliver the app and verify sign-in without a separate frontend deployment or expense API.

**Consequences**

- The owner needs the hosted service to load the app. There is no offline availability commitment. Moving to a different origin does not move the saved list.

**Alternatives Considered**

- Separate frontend hosting and a second FastAPI service add operational overhead; a local-only installation was not selected.

### ARD-DEC-003 — Verify locally and monitor production at the hosting layer

- **Status:** Accepted
- **Related Requirements:** PRD-FR-001, PRD-NFR-001, PRD-FR-002

**Decision**

Verify with sample data locally in current desktop Chrome, Firefox, and Safari, then deploy to one production service. Use provider-native availability metrics and outage alerts only; do not add browser telemetry.

**Rationale**

This covers the selected browsers and makes hosted outages visible without collecting browser activity or expense data.

**Consequences**

- There is no separate managed staging environment, and hosting alerts cannot diagnose storage failures in the owner's browser or confirm Google sign-in is working.

**Alternatives Considered**

- A separate managed staging environment and manual-only availability checks were not selected.

### ARD-DEC-004 — Verify one Google account and keep tracker sessions in memory

- **Status:** Accepted
- **Related Requirements:** PRD-FR-002, PRD-NFR-001

**Decision**

Use Google OpenID Connect and match the verified Google subject to a single server-configured approved subject. Keep the tracker session only in the active React page's memory, with a fixed expiry determined by the release configuration (ARC-OQ-006). Require explicit Google sign-in again after sign-out, full browser close, or expiry. Do not persist a tracker session or use Google's existing sign-in state to bypass the tracker's signed-out screen.

**Rationale**

Server-side identity verification restricts who can start a session, and volatile browser state prevents browser session restoration from restoring tracker access. Expense records remain independent of session state.

**Consequences**

- Reloading the page also requires sign-in. Google must be available to start a new session. The session gates access through the tracker only; it is not a security boundary around IndexedDB.

**Alternatives Considered**

- A session cookie alone could be restored by the browser. Persistent sign-in and additional identity providers were not selected.

## 8. API and Integration Architecture

### ARD-API-001 — Web application delivery

- **Type:** File over HTTPS
- **Operation/Topic:** `GET /` and `GET /assets/{asset}` for files referenced by the entry document (assumption: asset prefix follows this convention unless repository conventions dictate otherwise).
- **Provider:** COMP-004
- **Consumers:** EXT-001
- **Authentication:** None for app files. The tracker gates access to the expense form and list through COMP-005; delivery requests do not grant access to records stored in another browser profile.
- **Versioning:** No public API version. Serve an entry document and its matching asset build together.

**Request/Input Contract**

A GET request for the entry document or a bundled asset. No request body, query parameter, or path segment carries an expense. The app exposes no expense endpoint; COMP-003 uses the browser's native IndexedDB API directly.

**Response/Output Contract**

Return the HTML entry document or requested static asset with its corresponding content type. No response contains saved expense records.

**Error Handling**

Return `404` for missing files and a standard server error for delivery failures. File GETs are side-effect-free and may be retried by reloading. A failed database write is handled locally; the app does not automatically retry the append.

### ARD-API-002 — Google sign-in

- **Type:** OpenID Connect over HTTPS
- **Operation/Topic:** `GET /auth/google/start` and `GET /auth/google/callback`; server-to-server Google token exchange in the authorization code flow.
- **Provider:** COMP-006 for tracker endpoints; EXT-003 for identity verification.
- **Consumers:** COMP-005 through EXT-001; COMP-006 consumes Google's OpenID Connect endpoints.
- **Authentication:** Bind the flow to the initiating browser with short-lived, single-use transaction state, nonce, and PKCE. Verify the ID token signature, issuer, audience, expiry, and nonce before comparing its subject to the approved subject. Use the configured HTTPS callback URI.
- **Versioning:** No public tracker sign-in API version; use Google's supported OpenID Connect endpoints.

**Request/Input Contract**

Start sign-in from the tracker in a popup. Google returns an authorization code and state or an error to the callback. The callback exchanges the code with Google over HTTPS. Neither the sign-in requests nor their responses carry expense data.

**Response/Output Contract**

Redirect the popup to Google at flow start. The callback returns a non-cacheable same-origin page that sends only a flow-bound outcome and, on success, the session expiry to the opener. Set the exact target origin; the opener checks the message origin, popup window, and pending flow before accepting the result. Do not return Google tokens to React.

**Error Handling**

Report an unapproved account as not allowed. If the popup is blocked or closed, sign-in is cancelled, verification fails, or Google is unavailable, remain signed out and allow a new attempt. Retire the failed or completed attempt so a late result cannot open a session.

## 9. Data Architecture

### DATA-001 — Expense record

- **Purpose:** Store the date, amount, and description needed to review a manually recorded business expense.
- **System of Record:** IndexedDB for the production origin in the owner's browser profile.
- **Classification:** Confidential (assumption: business expense amounts and descriptions are non-public).
- **Retention:** No app-managed expiry or deletion. Records remain while the browser retains the site's data; clearing or losing that data may permanently remove them. Ending a tracker session does not delete records.
- **Key Relationships:** No foreign keys or account record. Each expense has a local database key and uses the same configured business currency. Expenses are not keyed to the Google account.
- **Representation:** Store the expense date as a date-only value to avoid time-zone shifts, the amount as an exact decimal string, and the description as plain text. Compare the date against the device's local date. The business currency is TBD (ARC-OQ-002).

### DATA-002 — Approved identity and transient session state

- **Purpose:** Identify the one Google account allowed to start a tracker session and enforce the session expiry.
- **System of Record:** Server-side release configuration for the approved Google subject and session duration. Active tracker session state exists only in the React page's memory.
- **Classification:** Treat the account identifier as private configuration and Google credentials and tokens as sensitive.
- **Retention:** Retain the approved subject until it is changed under the owner-approved procedure (ARC-OQ-007). Retire sign-in transaction state on completion or timeout; discard Google tokens after verification. Do not persist tracker session state or restore it on browser restart.
- **Key Relationships:** No relationship to individual expense records.
- **Representation:** One Google subject under the verified Google issuer, a configured session duration, and a transient verified-session flag and expiry in React.

### Data Migration

- **Required:** No.
- **Approach:** Start with an empty expense list. No import or automated transfer of existing records is in scope.

## 10. Security Architecture

### ARD-SEC-001 — Keep expense data inside the owner's browser

- **Related Requirements:** PRD-NFR-001

The implementation must:

- Deliver the app over HTTPS, render descriptions as plain text, and rely on browser origin and profile isolation plus the owner's existing device and profile protections. Disk encryption is not a release prerequisite.
- Tell the owner that the list is stored only in this browser, clearing site data can remove it, and the tracker cannot recover it. Explain that signing in does not sync records or protect them from direct inspection of the browser profile's saved data.

The implementation must not:

- Transmit expense data to FastAPI, the hosting provider, Google, or any third party, including during sign-in or through URLs, telemetry, or logs.
- Treat tracker sign-in as a guarantee of privacy from anyone who can directly inspect the same device and browser profile's saved data.

### ARD-SEC-002 — Restrict tracker access to an active owner session

- **Related Requirements:** PRD-FR-002, PRD-NFR-001

Require a verified Google identity matching the one approved subject before granting access through the tracker. Do not authorize by email or by the presence of a Google browser session. Keep tracker session state out of cookies, IndexedDB, local storage, and session storage. A short-lived sign-in transaction cookie, if used, must be Secure and HttpOnly, allow the top-level Google callback, and never grant tracker access. While signed out, suppress expense reads, rendering, and submissions through the tracker. On session end, clear expense UI state, ignore late read or save results, and leave committed records intact.

### Security Controls

- **Authentication:** Verify Google sign-in server-side and allow only the pre-approved Google subject. The owner relies on existing device and profile access controls to protect stored data directly.
- **Authorization:** An active tracker session gates the expense form, submissions, and list; there are no application roles or expense API. Browser origin and profile isolation determine direct access to the local database.
- **Secrets Management:** Store Google client credentials and any sign-in state protection keys in managed server-side configuration, outside the client bundle. Hosting credentials stay with the provider and release operator.
- **Encryption:** HTTPS protects app delivery and sign-in in transit. Expense data is not transmitted. At rest, rely on existing device and browser-profile protections; no app-managed encryption or mandatory disk encryption.
- **Audit Logging:** No expense audit log and no special compliance requirement. Provider logs, if retained by the platform, must not contain expense data, Google tokens, authorization codes, or sign-in transaction values; omit callback query strings from logs.
- **Dependency/CVE Scanning:** Enforced by BuildIQ's build checks
- **SBOM:** Not in scope for now

## 11. Reliability, Performance, and Scalability

### ARD-OPS-001 — Save-to-display performance

- **Target:** With 1,000 existing sample entries and an active session, a valid submission commits and becomes visible in the list within 1 second in each current desktop Chrome, Firefox, and Safari browser.
- **Validation Method:** On a local production build, seed 1,000 entries, sign in, and measure elapsed time from submitting a valid entry to its appearance in the list. Record browser versions, test hardware, and timings. The sample size is a test condition, not a supported-record limit.

### ARD-OPS-002 — Persistence and save integrity

- **Target:** A committed record is visible again after a full browser close and reopen and successful sign-in on the same origin and profile with site data intact. An invalid or aborted write adds no record and never shows a success state.
- **Validation Method:** In each supported test browser, sign in and save a sample record, restart the browser, and reopen the app. Verify the record is hidden until sign-in and reappears afterward. Exercise invalid input and a failed storage write while signed in; compare the stored and displayed lists before and after each attempt.

### ARD-OPS-003 — Hosted reachability

- **Target:** Provider availability monitoring checks the production app entry URL over HTTPS, and provider-native outage alerts reach the designated operator. No uptime percentage or alert-response time was specified.
- **Validation Method:** Verify a successful production HTTPS response, confirm the provider reports the endpoint as reachable, and verify alert delivery using the provider's test notification or a provider-supported check against a failing test URL.

## 12. Observability

- **Logging:** No application activity logging. Use only provider platform logs for hosting issues if available, without recording expense data or sensitive sign-in values (ARD-SEC-002 and Security Controls).
- **Metrics:** Provider-native availability metrics only. KPI-001 is measured manually from receipts and bank records, not from app instrumentation.
- **Tracing:** No application tracing or browser telemetry.
- **Alerting:** Use provider-native outage alerts to notify the release operator; provider and recipient are tracked under ARC-OQ-001 and ARC-OQ-004.
- **Sensitive Data Restrictions:** Never send expense fields, database contents, or user-entered values to logging, monitoring, or alerting services.

## 13. Deployment Architecture

- **Environments:** Local development and testing with sample data; one managed production service. No separate managed staging environment.
- **Deployment Model:** Build the React assets and deploy them with FastAPI. Serve them at the same production HTTPS origin across releases; verify app delivery, alerts, and Google sign-in with the approved account on the intended device and browser before the owner enters real records. Show the owner how to sign out and explain that sign-in does not sync, recover, or protect records against direct inspection of the browser profile.
- **Configuration Management:** Use provider settings for HTTPS, origin, and alerts. Set the business currency as one non-secret release configuration value (assumption); do not add a per-entry selector. Confirm the currency and its display precision before release (ARC-OQ-002). Register the production HTTPS callback with Google, configure the approved subject and session duration server-side (ARC-OQ-005 and ARC-OQ-006), and keep Google client credentials in managed server-side configuration.
- **Rollback:** Not in scope for now
- **Infrastructure as Code:** Not in scope for now

## 14. Testing Architecture

Required test levels:

- **Unit tests:** Cover today and past dates, invalid and future dates, missing fields, whitespace-only descriptions, and zero, negative, or non-numeric amounts. Cover approved-subject matching, session expiry, and denial of submissions while signed out.
- **Integration tests:** Verify IndexedDB append, list reads, transaction completion, and storage failure handling. Verify the Google callback rejects invalid or replayed sign-in responses and does not return Google tokens to React. Verify ending a session does not delete records or let a late read redisplay them.
- **Contract tests:** Verify that the FastAPI entry document and its referenced assets are served with the expected content types and that no expense endpoint is exposed. Check the sign-in redirect, callback, and success and error contracts in ARD-API-002.
- **End-to-end tests:** With sample data in current desktop Chrome, Firefox, and Safari, verify that the signed-out tracker offers Google sign-in without showing the form or list or accepting submissions. Verify that only the approved account unlocks them and that an unapproved account, cancellation, or failure leaves sign-in available for retry. Save and view valid entries, and confirm there are no edit, delete, or per-expense currency controls. Test sign-out, full browser close and reopen (including browser session restoration), and expiry separately: verify the form and list are unavailable and submissions are blocked until a fresh sign-in, and the record reappears afterward with site data intact. Verify the storage warning and that signing in from a different browser or after clearing site data does not show the saved entry.
- **Security tests:** Inspect network requests while loading, signing in, saving, and reading sample records; confirm no request carries record contents. Verify descriptions are displayed as text, not interpreted as markup. Verify session state is not persisted and sensitive sign-in values are excluded from logs.
- **Performance tests:** Run the 1,000-entry save-to-display check in ARD-OPS-001 on each selected browser.

Minimum quality expectations:

- **Coverage Threshold:** Enforced by BuildIQ's build checks
- **Blocking Security Severity:** Enforced by BuildIQ's build checks
- **Required Build/Lint Checks:** Enforced by BuildIQ's build checks

## 15. Architecture Constraints

- **ARC-CON-001** — Use React for the frontend and FastAPI for the backend, following the repository-supported stack.
- **ARC-CON-002** — Scope is limited to one owner, one device, one browser, and one fixed business currency. Compatibility testing across three browsers does not imply shared records or sync.
- **ARC-CON-003** — Expense records stay in IndexedDB. No server-side expense storage, expense API, backup, recovery, import, export, or in-app edit or delete operations.
- **ARC-CON-004** — Use one managed production HTTPS service with provider-native availability monitoring. No browser telemetry or separate managed staging environment.
- **ARC-CON-005** — No special compliance requirement, fixed deadline, or budget cap was identified in the Product Requirements.
- **ARC-CON-006** — Use only one pre-approved Google account. Sign-in gates use of the tracker, not direct inspection of the browser profile's saved data.

## 16. Risks and Trade-offs

| ID | Risk/Trade-off | Impact | Mitigation |
|---|---|---|---|
| ARC-RISK-001 | Site data is cleared, storage is unavailable, or the profile is lost | The list can be lost or new expenses cannot be saved | Warn that there is no recovery. Report read and write failures explicitly and retain unsaved input after a failed write while the session remains active. |
| ARC-RISK-002 | The production origin changes | The new origin cannot read the prior origin's database | Select the canonical origin before first real use and preserve it across deployments. |
| ARC-RISK-003 | A valid but incorrect entry is saved | The incorrect record remains in the list | Show field validation and tell the owner before saving that entries cannot be changed. |
| ARC-RISK-004 | Another person uses the owner's unlocked browser profile | That person can use the tracker during an active session or directly inspect locally stored expenses even while signed out | Show the owner how to sign out and rely on the owner's existing device and profile protections for direct access to stored data. |
| ARC-RISK-005 | The host is down when the owner opens the app | The owner may not be able to load the app even though the records remain on the device | Enable provider outage alerts and document that offline access is not guaranteed. |
| ARC-RISK-006 | Google sign-in is unavailable or the owner loses access to the approved account | The owner cannot start a new session even though the expenses remain in the browser | Verify sign-in with the approved account before rollout, tell the owner to maintain access to that account, and resolve the approved-account replacement procedure (ARC-OQ-007). |

## 17. Open Architecture Questions

| ID | Question | Owner | Status | Decision/Due Date |
|---|---|---|---|---|
| ARC-OQ-001 | Which managed provider and stable production HTTPS origin will serve the app? | Release operator | Open | During implementation, before first production use |
| ARC-OQ-002 | What is the business currency and its display precision? Carries forward OQ-001 from the Product Requirements. | Business owner | Open | Before release |
| ARC-OQ-003 | Which repository paths house the React UI, validation, IndexedDB adapter, FastAPI delivery, browser session gate, and FastAPI sign-in components? | Implementation lead | Open | At implementation kickoff |
| ARC-OQ-004 | Which operator or contact receives the provider's outage alerts? | Business owner and release operator | Open | Before production launch |
| ARC-OQ-005 | Which Google account should be approved, and how will its verified subject be provisioned? Carries forward OQ-002 from the Product Requirements. | Business owner and release operator | Open | Before first use |
| ARC-OQ-006 | What fixed expiry should apply if the owner remains signed in with the browser open? Carries forward OQ-003 from the Product Requirements. | Business owner | Open | Before release |
| ARC-OQ-007 | What operator procedure authorizes and replaces the approved subject if the owner loses account access? Carries forward OQ-004 from the Product Requirements. | Business owner and release operator | Open | Before release |

## 18. Feature Mapping

**FEAT-001 — Manual expense log:** The signed-in owner records expenses and views them in one browser-local list. Implements PRD-FR-001 and PRD-NFR-001 and depends on PRD-FR-002 for access.

**FEAT-002 — Owner login:** The owner signs in with one pre-approved Google account before recording or viewing expenses and signs out to end access through the tracker. Implements PRD-FR-002 and PRD-NFR-001.

| Feature | Relevant Components | Decision IDs | Interface IDs | Security IDs |
|---|---|---|---|---|
| FEAT-001 | COMP-001, COMP-002, COMP-003, COMP-004, COMP-005 | ARD-DEC-001, ARD-DEC-002, ARD-DEC-003, ARD-DEC-004 | ARD-API-001 | ARD-SEC-001, ARD-SEC-002 |
| FEAT-002 | COMP-001, COMP-004, COMP-005, COMP-006 | ARD-DEC-002, ARD-DEC-003, ARD-DEC-004 | ARD-API-001, ARD-API-002 | ARD-SEC-001, ARD-SEC-002 |
