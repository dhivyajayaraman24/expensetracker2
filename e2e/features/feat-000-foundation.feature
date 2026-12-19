@FEAT-000
Feature: FEAT-000 Application foundation
  The application foundation protects private expense tracking until a real
  tracker sign-in exists, while still allowing deterministic preview checks.

  @FEAT-000 @FAC-001
  Scenario: Signed-out foundation shell protects expense controls
    Given a visitor opens the tracker with preview access unavailable
    When the application foundation is shown
    Then the visitor sees the signed-out tracker shell
    And the visitor sees the browser storage warning
    And the visitor can switch between light and dark themes
    And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses

  @FEAT-000 @FAC-002
  Scenario: Preview login confirms configured credentials when display is enabled
    Given preview access is enabled
    And credential display is enabled
    And the disposable preview account has been seeded from runtime configuration
    When a visitor checks the preview login with the configured credentials
    Then the credentials are accepted as preview-only
    And the configured email, role, and password are displayed
    And the tracker remains signed out
    And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses

  @FEAT-000 @FAC-002
  Scenario: Preview login confirms configured credentials when display is disabled
    Given preview access is enabled
    And credential display is disabled
    And the disposable preview account has been seeded from runtime configuration
    When a visitor checks the preview login with the configured credentials
    Then the credentials are accepted as preview-only
    And the configured email, role, and password are not displayed
    And the tracker remains signed out
    And the visitor does not see controls for adding, editing, importing, exporting, or deleting expenses
