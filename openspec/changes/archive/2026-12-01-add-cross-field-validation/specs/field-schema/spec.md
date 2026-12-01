## MODIFIED Requirements

### Requirement: Validation is validator-agnostic
`FieldValidator` SHALL accept either a Standard Schema-compliant object (zod, valibot, yup,
etc. via `@standard-schema/spec`) or a plain function
`(value, context: ValidationContext) => string | true`. EzForm SHALL NOT depend on, import,
or special-case any specific validation library.

#### Scenario: Using a zod schema as a field validator
- **WHEN** a field's `validate` is a zod schema instance
- **THEN** the engine calls it via `schema['~standard'].validate(value)`, identically to any
  other Standard Schema-compliant validator

#### Scenario: Using a plain function as a field validator
- **WHEN** a field's `validate` is `(value) => value ? true : 'Required'`
- **THEN** the engine calls it directly and treats a non-`true` return as a single error message

#### Scenario: A function validator reads another field
- **WHEN** a field's `validate` is `(value, { values }) => value === values.password || 'Passwords must match'`
- **THEN** `values` holds the whole form's current values, so the check compares against the
  live `password` value

## ADDED Requirements

### Requirement: The schema can carry a form-level validator
`FormSchema` SHALL accept an optional `validate` (`FieldValidator | FieldValidator[]`) that
runs against the whole form's values, in the same nested shape as `values`.

#### Scenario: Whole-form schema
- **WHEN** a schema declares `validate: yup.object({ password: string(), confirm: string().oneOf([yup.ref('password')]) })`
- **THEN** the form validates with that object schema as-is, and the fields stay flat in
  `values` (no group needed)
