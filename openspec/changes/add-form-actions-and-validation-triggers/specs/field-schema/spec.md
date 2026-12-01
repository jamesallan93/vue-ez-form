## ADDED Requirements

### Requirement: Input entries can override validation triggers
`InputFieldEntry` SHALL accept optional `validateOnBlur` and `validateOnChange` booleans that
override the form's and the app's setting for that field only.

#### Scenario: Async check only on blur
- **WHEN** a field declares `validateOnChange: false` and the form uses the defaults
- **THEN** typing in it does not validate it, and blurring it does
