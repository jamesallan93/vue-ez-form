## MODIFIED Requirements

### Requirement: Group validation refreshes children before layering cross-field errors
`validateGroup` SHALL first re-run each child's own validation, then run the group's own
validator and attribute each resulting issue to the field at the issue's full `path` under
the group (every segment joined, so a nested child is reached), or to
`state.groupErrors[name]` if the issue has no `path` or no field matches it. A group's
cross-field errors SHALL be stored apart from each field's own errors and replaced, not
appended, on every run.

#### Scenario: Repeated group validation doesn't accumulate stale errors
- **WHEN** `validateGroup(name)` is called twice in a row, and the second call's cross-field
  check passes
- **THEN** no error from the first call remains on any child field

#### Scenario: A nested group child carries its real value into the parent's cross-field check
- **WHEN** a group's child is itself a `GroupFieldEntry` (e.g. `address` nested inside
  `shipping`)
- **THEN** the parent group's own `validate` receives that child's actual reconstructed
  value (an object of its own fields) under its key, not `undefined`

#### Scenario: Issue routed to a nested child
- **WHEN** a group's validator reports an issue with path `['address', 'city']`
- **THEN** the error lands on `state.fields['<group>.address.city']`

## ADDED Requirements

### Requirement: Function validators receive a validation context
Every function validator (on a field, group, array, or the form) SHALL be called as
`validator(value, context)`, where `context` is `{ values, parent, path }`: `values` is the
whole form's current values, `parent` is the object holding the validated entry (the form's
values for a top-level entry, the group or array item otherwise), and `path` is the entry's
full dotted path (`''` for the form). Standard Schema validators SHALL keep being called with
the value only.

#### Scenario: Sibling inside an array item
- **WHEN** an array item's `confirm` field validates with `(v, { parent }) => v === parent.password || 'Must match'`
- **THEN** `parent` is that same item's values, so each row compares with its own password

### Requirement: Form-level validation routes issues by path
The engine SHALL run `FormSchema.validate` against the whole form's values, attribute each
issue to the field at its full `path`, and put issues with no path or no matching field in
`state.formErrors`. `validateAll` SHALL include it, and `isValid` SHALL be `false` while
`formErrors` is non-empty or any field holds a form-level error.

#### Scenario: Mismatch from a whole-form schema
- **WHEN** the form-level schema reports `'Passwords must match'` at path `['confirm']`
- **THEN** `state.fields.confirm.errors` contains that message, alongside the field's own errors

### Requirement: Dependent validators re-run live
When a field's value changes or it blurs, the engine SHALL re-validate, besides that field:
every validator whose last run read the changed value through its context, every ancestor
group and array of the field, and the form-level validator.

#### Scenario: Typing the password re-checks a touched confirmation
- **WHEN** `confirm` validates with `(v, { values }) => v === values.password || 'Passwords must match'`,
  `confirm` is touched and currently matches, and the user edits `password`
- **THEN** `confirm` is re-validated immediately and shows `'Passwords must match'`

### Requirement: Live re-validation waits for interaction
A dependent field SHALL only re-run live once it is touched or a submit was attempted. A
group, array, or the form SHALL only re-run live once any field under it is touched or a
submit was attempted.

#### Scenario: Untouched dependent stays quiet
- **WHEN** the same form's `confirm` field has not been touched and no submit was attempted,
  and the user edits `password`
- **THEN** `confirm` is not re-validated and shows no error

### Requirement: Stale async validation results are discarded
When a validator runs again before its previous async run settles, the engine SHALL keep only
the newest run's result.

#### Scenario: Slow earlier run settles last
- **WHEN** a field's async validator is started twice and the first run resolves after the second
- **THEN** the field's errors reflect the second run

### Requirement: Reset clears cross-field errors
`resetForm` SHALL clear `state.formErrors` and every group or form-level error on fields.

#### Scenario: Reset clears form-level errors
- **WHEN** `resetForm()` is called
- **THEN** `state.formErrors` is empty and no field holds a group or form-level error
