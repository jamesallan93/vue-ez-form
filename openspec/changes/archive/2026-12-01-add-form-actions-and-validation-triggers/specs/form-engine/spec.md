## MODIFIED Requirements

### Requirement: Reset and programmatic value changes are supported
`resetForm(state?)` SHALL accept `{ values?, touched?, errors? }`. It SHALL restore every field
to `state.values` at its path (or, when missing, its initial value with the existing
precedence), clear all errors/touched/dirty/submitAttempted state, then apply
`state.touched` as touched flags and `state.errors` as manual errors. `setValues(values)`
SHALL overwrite field values without resetting touched/errors, for silent programmatic prefill.

#### Scenario: Resetting after a failed submit
- **WHEN** `resetForm()` is called after a submit attempt left `submitAttempted: true`
- **THEN** `submitAttempted` becomes `false` and no field shows an error, even if untouched

#### Scenario: Resetting to new values
- **WHEN** `resetForm({ values: { email: 'a@b.com', password: '' } })` is called
- **THEN** `values.email` is `'a@b.com'`, every field is untouched and not dirty against those values

## ADDED Requirements

### Requirement: Validation triggers are configurable
The engine SHALL validate on value change only when the field's resolved `validateOnChange`
is `true`, and on blur only when its resolved `validateOnBlur` is `true`. Each resolves from
the field entry, then the form option, then the app-wide config, then `true`. A skipped
trigger SHALL skip the whole live chain (the field, its dependents, ancestor groups and
arrays, the form-level validator). Blur SHALL still mark the field touched, and submit SHALL
always validate everything.

#### Scenario: Form validates on blur only
- **WHEN** a form sets `validateOnChange: false` and the user types into a touched field
- **THEN** no validator runs until the field blurs or the form is submitted

#### Scenario: Field override wins
- **WHEN** the app config sets `validateOnChange: false` and one field sets `validateOnChange: true`
- **THEN** that field validates while typing and the others don't

### Requirement: Field values and touched flags can be set from code
The engine SHALL provide `setFieldValue(path, value)`, `setFieldTouched(path, touched)` and
`setTouched(record)`. `setFieldValue` SHALL update `dirty` and run the change trigger as if the
user had typed the value. Unknown paths SHALL be ignored.

#### Scenario: Setting one field from a button
- **WHEN** `setFieldValue('email', 'test')` is called
- **THEN** `values.email` is `'test'` and the field's dependents re-validate if they are touched

### Requirement: Manual errors can be set from code
The engine SHALL provide `setFieldError(path, message | undefined)` and `setErrors(record)`.
A manual error SHALL show before the field's other errors, SHALL be cleared the next time
that field validates, and `undefined` SHALL clear it at once. A path that names no field
SHALL add the message to `formErrors`.

#### Scenario: Showing an API error on a field
- **WHEN** the submit handler calls `setErrors({ email: 'The email has already been taken.' })`
- **THEN** the email field shows that message, and it disappears once the user edits the email

### Requirement: Flat read-only views of field meta
The engine SHALL expose `errors` (path → first error), `touched` and `dirty` (path → boolean),
derived from `state.fields`.

#### Scenario: Reading errors by name
- **WHEN** the email field has errors `['Invalid email', 'Too short']`
- **THEN** `errors.email` is `'Invalid email'`

### Requirement: Submit handler receives actions and may be async
`handleSubmit(onValid)` SHALL call `onValid(values, actions)` where `actions` holds the form
actions. When `onValid` returns a promise, `isSubmitting` SHALL stay `true` until it settles;
a rejection SHALL reset `isSubmitting` and propagate.

#### Scenario: Reset after a successful request
- **WHEN** the submit handler awaits an API call and then calls `actions.resetForm()`
- **THEN** `isSubmitting` is `true` during the call, and afterwards the form is reset and `isSubmitting` is `false`
