@FEAT-002
Feature: FEAT-002 Owner login
  The owner signs in with the one pre-approved Google account before using the
  tracker, and every ended or stale session returns to the signed-out gate.

  @FEAT-002 @FAC-001
  Scenario: Approved Google sign-in opens the protected tracker
    Given the tracker opens with no active owner session
    When the owner views the signed-out tracker
    Then only the public tracker chrome and Google sign-in are available
    And the expense record and list navigation are unavailable
    When the owner completes Google sign-in with the pre-approved account
    Then the protected record and list navigation are available
    And the owner can choose the record view and the list view

  @FEAT-002 @FAC-002
  Scenario: Unapproved Google account remains signed out
    Given the tracker opens with no active owner session
    When sign-in finishes with a Google account that is not approved
    Then the tracker shows that the account is not allowed
    And the protected record and list navigation remain unavailable
    And Google sign-in is available again for retry

  @FEAT-002 @FAC-002
  Scenario: Cancelled or closed Google sign-in remains retryable
    Given the tracker opens with no active owner session
    When the Google sign-in popup is cancelled or closed before approval
    Then the tracker remains signed out
    And the protected record and list navigation remain unavailable
    And Google sign-in is available again for retry

  @FEAT-002 @FAC-002
  Scenario: Blocked popup or failed Google sign-in remains retryable
    Given the tracker opens with no active owner session
    When the Google sign-in popup is blocked or Google sign-in fails
    Then the tracker remains signed out
    And the protected record and list navigation remain unavailable
    And Google sign-in is available again for retry

  @FEAT-002 @FAC-003
  Scenario: Signing out ends access until fresh approval
    Given the owner has an active approved tracker session
    And a saved expense is visible in the protected list
    When the owner signs out
    Then the tracker returns to Google sign-in
    And protected actions are denied
    When the owner completes Google sign-in with the pre-approved account
    Then the saved expense is visible again

  @FEAT-002 @FAC-003
  Scenario: Sign-out in another tracker tab ends access here
    Given the owner has the tracker open in two tabs with an active approved session in this tab
    And a saved expense is visible in the protected list
    When the owner signs out from the other tracker tab
    Then this tab returns to Google sign-in
    And protected actions are denied
    When the owner completes Google sign-in with the pre-approved account
    Then the saved expense is visible again

  @FEAT-002 @FAC-003
  Scenario: Reload requires fresh approval before protected access
    Given the owner has an active approved tracker session
    And a saved expense is visible in the protected list
    When the owner reloads the tracker
    Then the tracker returns to Google sign-in
    And protected actions are denied
    When the owner completes Google sign-in with the pre-approved account
    Then the saved expense is visible again

  @FEAT-002 @FAC-003
  Scenario: Full browser reopen with restoration requires fresh approval
    Given the owner has an active approved tracker session
    And a saved expense is visible in the protected list
    When the browser fully closes and reopens with the tracker restored
    Then the tracker returns to Google sign-in
    And protected actions are denied
    When the owner completes Google sign-in with the pre-approved account
    Then the saved expense is visible again

  @FEAT-002 @FAC-003
  Scenario: Already-expired session state requires fresh approval
    Given the tracker resumes with an owner session that is already expired
    When the owner attempts a protected tracker action
    Then the tracker returns to Google sign-in
    And protected actions are denied
    When the owner completes Google sign-in with the pre-approved account
    Then the protected record and list navigation are available
