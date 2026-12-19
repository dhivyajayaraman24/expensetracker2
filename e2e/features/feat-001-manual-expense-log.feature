Feature: FEAT-001 Manual expense log
  The signed-in owner records expenses manually and reviews them in one
  browser-local list that keeps saved entries immutable.

  @FEAT-001 @FAC-001
  Scenario: Saving today's expense and a past expense opens the read-only list
    Given the owner is signed in on March 10, 2025 with an empty expense list
    When the owner saves an expense dated March 10, 2025 for 18.40 described as "Downtown client parking"
    Then the expense list opens with a saved confirmation
    And the list shows March 10, 2025, 18.40, and "Downtown client parking"
    And the list has no edit, delete, or currency-picker controls
    When the owner records another expense dated February 14, 2025 for 143.25 described as "Printer paper restock"
    Then the expense list opens with a saved confirmation
    And the list shows February 14, 2025, 143.25, and "Printer paper restock"
    And the list still has no edit, delete, or currency-picker controls

  @FEAT-001 @FAC-002
  Scenario: Missing required fields do not add an expense
    Given the owner is signed in on March 10, 2025 with one saved expense in the list
    When the owner tries to save an expense with no date, no amount, and no description
    Then the form explains that the date is required
    And the form explains that the amount is required
    And the form explains that the description is required
    And the expense list is unchanged

  @FEAT-001 @FAC-002
  Scenario: Blank descriptions and invalid dates do not add an expense
    Given the owner is signed in on March 10, 2025 with one saved expense in the list
    When the owner tries to save an expense dated February 28, 2025 for 22.10 with a description made only of spaces
    Then the form explains that the description is required
    And the expense list is unchanged
    When the owner tries to save an expense dated February 30, 2025 for 22.10 described as "Invalid calendar date"
    Then the form explains that the date must be a real calendar date
    And the expense list is unchanged
    When the owner tries to save an expense dated March 11, 2025 for 22.10 described as "Future supplier invoice"
    Then the form explains that the date cannot be in the future
    And the expense list is unchanged

  @FEAT-001 @FAC-002
  Scenario: Zero, negative, and nonnumeric amounts do not add an expense
    Given the owner is signed in on March 10, 2025 with one saved expense in the list
    When the owner tries to save an expense dated March 9, 2025 for 0.00 described as "Zero amount check"
    Then the form explains that the amount must be greater than zero
    And the expense list is unchanged
    When the owner tries to save an expense dated March 9, 2025 for -4.50 described as "Negative amount check"
    Then the form explains that the amount must be greater than zero
    And the expense list is unchanged
    When the owner tries to save an expense dated March 9, 2025 for twelve dollars described as "Nonnumeric amount check"
    Then the form explains that the amount must be a decimal number
    And the expense list is unchanged

  @FEAT-001 @FAC-003
  Scenario: Empty saved list offers a way to record an expense
    Given the owner is signed in on March 10, 2025 with a clean browser profile
    When the saved expense list is read successfully
    Then the list says there are no expenses yet
    And the owner can choose to record an expense

  @FEAT-001 @FAC-003
  Scenario: Read failure is shown as unavailable instead of empty
    Given the owner is signed in on March 10, 2025 and browser expense storage cannot be read
    When the owner opens the expense list
    Then the list says saved expenses are unavailable
    And the list does not say there are no expenses yet

  @FEAT-001 @FAC-003
  Scenario: Failed save keeps the draft and adds no row
    Given the owner is signed in on March 10, 2025 with one saved expense in the list
    When the owner tries to save March 9, 2025 for 64.05 described as "Courier delivery" and browser storage rejects the save
    Then the form says the expense was not saved
    And the draft still shows March 9, 2025, 64.05, and "Courier delivery"
    And the expense list is unchanged

  @FEAT-001 @FAC-004
  Scenario: Sign-out hides expense controls until fresh sign-in restores the saved list
    Given the owner is signed in on March 10, 2025 with "Downtown client parking" saved in this browser
    When the owner signs out
    Then the record and list controls are hidden
    And a new expense submission is denied
    When the owner signs in again with the approved account in the same browser without clearing site data
    Then the saved list shows "Downtown client parking"
    And the previous unsaved draft is not restored

  @FEAT-001 @FAC-004
  Scenario: Full close and reopen hides expense controls until fresh sign-in restores the saved list
    Given the owner is signed in on March 10, 2025 with "Downtown client parking" saved in this browser
    When the browser fully closes and later reopens the tracker with site data intact
    Then the record and list controls are hidden
    And a new expense submission is denied
    When the owner signs in again with the approved account in the same browser
    Then the saved list shows "Downtown client parking"
    And the previous unsaved draft is not restored

  @FEAT-001 @FAC-004
  Scenario: Expired session hides expense controls until fresh sign-in restores the saved list
    Given the tracker resumes on March 10, 2025 with an expired owner session and "Downtown client parking" saved in this browser
    When the owner attempts to submit a new expense
    Then the record and list controls are hidden
    And the submission is denied
    When the owner signs in again with the approved account in the same browser without clearing site data
    Then the saved list shows "Downtown client parking"
    And the previous unsaved draft is not restored

  @FEAT-001 @FAC-005
  Scenario: Browser-only storage warning explains loss, recovery, sync, and profile inspection
    Given the tracker is opened on March 10, 2025
    When the owner reviews the public tracker shell
    Then the browser-only storage warning explains that clearing browser data can remove the expense list
    And the warning explains that the tracker cannot recover removed expenses
    And the warning explains that expenses do not sync to another browser
    And the warning explains that someone with direct profile access may inspect saved browser data

  @FEAT-001 @FAC-005
  Scenario: Another clean browser does not show a saved expense
    Given "Downtown client parking" is saved in the owner's usual browser
    When the owner signs in with the approved account in another clean browser
    Then the saved list does not show "Downtown client parking"
    And the clean browser offers a way to record an expense

  @FEAT-001 @FAC-005
  Scenario: Cleared site data does not show a previously saved expense
    Given "Downtown client parking" is saved in this browser
    When the owner clears site data and signs in again with the approved account
    Then the saved list does not show "Downtown client parking"
    And the browser offers a way to record an expense
