## ADDED Requirements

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
