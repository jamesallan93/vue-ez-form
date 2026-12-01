# documentation Specification

## Purpose

What the docs site (`docs/guide/`) must cover and how: every public form feature explained
in plain language with a copy-pasteable example on the page it belongs to, a complete
signup form example, and a before/after note for every breaking change.

## Requirements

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

### Requirement: Every slot and submit pattern is documented on its page
The Handling forms page SHALL show, each with an example: disabling a button from `values`,
disabling a button from `fields` (with a note that keys are dotted paths), submitting with
`submitForm` from the slot, and native submit with `<Form as="form" @submit="handler">` plus
`<button type="submit">`. The Form API page SHALL list `as` and the full default slot props,
and keep the template-ref `submitForm` example.

#### Scenario: Looking up native submit
- **WHEN** a reader looks for how to submit with Enter or a submit button
- **THEN** the Handling forms page shows `as="form"` with a `type="submit"` button

### Requirement: The `.prevent` and button-type pitfalls are documented
The docs SHALL warn that `@submit.prevent` on `<Form>` throws (the handler's first argument is
the values, not an event) and that a button calling `submitForm` inside `as="form"` needs
`type="button"` to avoid submitting twice.

#### Scenario: Reader adds `.prevent`
- **WHEN** a reader checks the native submit section
- **THEN** a warning shows `@submit.prevent="submit"` is wrong and `@submit="submit"` is right

### Requirement: The signup example uses a native form
The signup form example SHALL use `<Form as="form">` with a `type="submit"` button.

#### Scenario: Copying the signup example
- **WHEN** a reader copies it and presses Enter in the confirm password field
- **THEN** the form submits
