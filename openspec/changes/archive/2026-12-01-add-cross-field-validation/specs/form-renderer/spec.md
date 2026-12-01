## ADDED Requirements

### Requirement: Form-level errors are displayed
`Form.vue` SHALL render the first message of `state.formErrors`, after the fields, when it is
non-empty, mirroring the group-error display.

#### Scenario: Pathless form-level issue
- **WHEN** the form-level validator reports an issue whose path matches no field
- **THEN** its message is rendered below the fields
