# Product Requirements Document (PRD)

## Document Metadata

- **Product/Application:** Simple Expense Tracker
- **Version:** 1.1

---

## 1. Executive Summary

A browser-based expense tracker for a small-business owner. The owner signs in with a pre-approved Google account, then manually records expenses and reviews them in a single saved list, so fewer expenses are missed.

## 2. Problem Statement

The owner has noticed specific expenses going unrecorded because the details are scattered across receipts, messages, and notes. The owner has not yet counted how often this happens.

## 3. Product Vision

The owner has one place in their usual browser to record and review business expenses.

## 4. Goals and Success Measures

### 4.1 Goals

- Give the owner one place to record and review expenses.
- Reduce the number of expenses that go unrecorded.

### 4.2 Success Measures

| ID | Measure | Baseline | Target | Measurement Method |
|---|---|---|---|---|
| KPI-001 | Count of business expenses not recorded | Not yet measured; count missed expenses in the two weeks before launch | Fewer missed expenses than in the baseline | Use receipts and bank records to identify expenses in each period. Compare them with the owner's existing records for the two weeks before launch and with the tracker for the first two weeks of use. |

## 5. Scope

### 5.1 In Scope

- Manually save an expense with a date, amount, and short description, then view it in the expense list.
- Sign in with one pre-approved Google account before recording or viewing expenses, and sign out to end access through the tracker.

### 5.2 Out of Scope

- Editing or deleting saved entries, refunds, and multiple currencies.
- Employee access, cross-device sync, and backup or recovery.
- Imports, exports, receipt uploads, totals, and reporting.
- Sign-in providers other than Google and protection against someone inspecting the browser profile's saved data directly.

## 6. Personas and Users

### PERSONA-001 — Small-business owner

- **Description:** The business owner and sole user of the tracker.
- **Primary Need:** Record and review business expenses in one place.
- **Key Pain Point:** Expenses are missed when details are scattered across receipts, messages, and notes.

## 7. Assumptions and Dependencies

### Assumptions

- ASM-001 — “Today” is determined by the device's local date (assumption).

### Dependencies

- DEP-001 — The browser must allow local storage and retain its saved data for the list to persist.
- DEP-002 — The owner's Google account must be approved before first use, and Google sign-in must be available when the owner needs to start a new session.

## 8. Functional Requirements

### PRD-FR-001 — Record and view expenses

- **Priority:** Must
- **Feature:** FEAT-001
- **Persona:** PERSONA-001

**Requirement**

The system shall let the signed-in owner save an expense with a valid date no later than today, an amount greater than zero in the business's single currency, and a non-blank short description. Each saved expense shall appear in the list and cannot be edited or deleted through the tracker.

**Business Rationale**

One place to record and review expenses reduces reliance on scattered records. Validating entries before saving matters because saved entries cannot be corrected in the first release.

**Acceptance Criteria**

1. While signed in, save an entry dated today and another dated in the past, each with a positive amount and a description. Both appear in the same list with the entered date, amount, and description.
2. Try saving with a required field missing, a blank description, a future or invalid date, or a zero, negative, or non-numeric amount. The tracker identifies the invalid field and adds no entry to the list.
3. Saved entries have no edit or delete controls, and the entry form does not offer a per-expense currency selector.

### PRD-FR-002 — Owner sign-in and sign-out

- **Priority:** Must
- **Feature:** FEAT-002
- **Persona:** PERSONA-001

**Requirement**

The tracker shall allow only the pre-approved Google account to start a session. The expense form and list shall be available through the tracker only during an active session. The owner shall be able to sign out and shall have to sign in again after signing out, fully closing the browser, or reaching session expiry. Ending a session shall not delete saved expenses.

**Business Rationale**

Sign-in limits who can record and view expenses through the tracker without moving expense records out of the owner's browser.

**Acceptance Criteria**

1. Open the tracker while signed out. It offers Google sign-in and does not show the expense form or list. Complete sign-in with the approved account and verify that both appear.
2. Attempt sign-in with a different Google account. The tracker indicates that the account is not allowed, and the expense form and list remain unavailable. If Google sign-in is cancelled or fails, the tracker remains signed out and offers sign-in again.
3. With a saved expense visible, test sign-out, a full browser close and reopen, and session expiry separately. In each case, verify that the tracker no longer shows saved expenses or accepts submissions until the owner completes sign-in again. After signing in again in the same browser with its saved data intact, verify that the saved expense reappears.

## 9. Non-Functional Requirements

### PRD-NFR-001 — Browser-only persistence

- **Category:** Privacy
- **Priority:** Must

**Requirement**

The system shall keep expense records in the browser on the owner's device without uploading them. It shall explain that clearing the browser's saved data can remove the list and that the tracker does not provide recovery. Sign-in restricts access through the tracker only; it does not protect records from direct inspection of the browser profile's saved data.

**Acceptance Criteria**

1. Save an expense, close the browser, and reopen the tracker on the same device in the same browser without clearing its data. After signing in again, the expense remains visible.
2. During sign-in, saving, and viewing, no network request carries expense data. Signing in to the tracker with the approved account in a different browser does not show the saved entry.
3. The tracker displays the browser-only storage warning. After its browser data is cleared and the owner signs in again, the previously saved entry no longer appears.

## 10. User Journeys

### JOURNEY-001 — Record and review an expense

1. The signed-in owner enters the expense date, amount, and short description.
2. The owner saves the entry. If validation fails, the tracker identifies what needs correcting without adding a list entry.
3. The owner sees the saved expense in the list and can find it again after reopening the tracker in the same browser and signing in.

**Related Requirements:** PRD-FR-001, PRD-NFR-001, PRD-FR-002

### JOURNEY-002 — Sign in and sign out

1. The owner opens the tracker while signed out and selects Google sign-in.
2. The owner completes sign-in with the pre-approved Google account. The tracker displays the expense form and any records already saved in that browser.
3. The owner signs out. The tracker hides the form and list without deleting saved expenses.

**Related Requirements:** PRD-FR-002, PRD-NFR-001

## 11. Feature Breakdown

### FEAT-001 — Manual expense log

- **Summary:** Record expenses manually and review them in one browser-local list.
- **Priority:** Must
- **Related Requirements:** PRD-FR-001, PRD-NFR-001

### FEAT-002 — Owner login

- **Summary:** Use one pre-approved Google account to sign in before recording or viewing expenses, and sign out to end access through the tracker.
- **Priority:** Must
- **Related Requirements:** PRD-FR-002, PRD-NFR-001

## 12. Constraints

- CON-001 — First release is limited to one owner, one device, one browser, and one business currency.
- CON-002 — No fixed deadline, budget cap, or special compliance requirement was identified.
- CON-003 — Sign-in is limited to one pre-approved Google account. Saved records still rely on the owner's device and browser-profile protections.

## 13. Risks

| ID | Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|---|
| RISK-001 | The browser's saved data is cleared | The saved list can be lost | Not assessed | Display the browser-only storage warning and explain that the tracker cannot recover the list. |
| RISK-002 | The owner saves a valid entry with a typo | An inaccurate entry remains in the list | Not assessed | Reject missing or invalid values before saving; explain that saved entries cannot be changed. |
| RISK-003 | Google sign-in is unavailable or the owner loses access to the approved account | The owner cannot start a new session even if the expenses are still stored in the browser | Not assessed | Verify sign-in with the approved account before rollout and tell the owner to maintain access to that account. |

## 14. Open Questions

| ID | Question | Owner | Status | Decision/Due Date |
|---|---|---|---|---|
| OQ-001 | Which currency does the business use? | Business owner | Open | Before release |
| OQ-002 | Which Google account should be approved? | Business owner | Open | Before first use |
| OQ-003 | When should a session expire if the owner stays signed in and leaves the browser open? | Business owner | Open | Before release |
| OQ-004 | How should the approved account be replaced if the owner loses access to it? | Business owner | Open | Before release |

## 15. Release and Rollout Considerations

- **Target Release:** First release; no fixed launch date.
- **Rollout Approach:** Release to the business owner on the intended device and browser. Establish the two-week baseline before launch and measure the first two weeks of use. Approve and verify the owner's Google account before the owner records real expenses.
- **Migration Considerations:** No automated migration or import is in scope.
- **Training/Support Considerations:** Explain that saved entries cannot be changed and clearing browser data can remove the list. Show the owner how to sign out and explain that signing in does not sync, recover, or protect records from direct inspection of the browser profile.

## 16. Definition of Product Success

The product is successful when:

- The first two weeks of use have fewer missed expenses than the two weeks before launch.
- All Must-priority requirements are accepted.
- Required quality and privacy outcomes are evidenced by the acceptance checks. No special compliance outcome was identified.