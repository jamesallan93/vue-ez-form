## ADDED Requirements

### Requirement: Form features are documented simply, with examples
Every public form feature SHALL be documented in the guide in plain language with at least
one copy-pasteable example: the form actions, the default slot, the template ref, the submit
handler arguments, the flat views, validation triggers, and cross-field validation
(form-level `validate`, context functions, live re-validation).

#### Scenario: Looking up an action
- **WHEN** a reader looks for how to show an API error on a field
- **THEN** the Form API page shows `setErrors` with a short example

### Requirement: A complete signup form example
The guide SHALL include a signup form example page (name, email, password, confirm password)
that compares the two passwords with a form-level schema, shows the context-function
alternative, validates live, and puts API errors on the right fields with `setErrors`.

#### Scenario: Copying the example
- **WHEN** a reader copies the signup example into a project with EzForm and yup installed
- **THEN** it runs as-is, and typing a different confirm password shows "Passwords must match"

### Requirement: Breaking changes carry a migration note
A breaking API change SHALL be documented next to the API with a before/after line.

#### Scenario: resetForm signature
- **WHEN** a reader used `resetForm({ email: 'x' })`
- **THEN** the Form API page shows it is now `resetForm({ values: { email: 'x' } })`
