## MODIFIED Requirements

### Requirement: The default slot exposes form state and actions
`Form.vue` SHALL render a scoped default slot, after the fields and form-level error, whose
scope holds `values`, `fields` (the live `state.fields`, keyed by full dotted path),
`errors`, `touched`, `dirty`, `isSubmitting`, `isValid`, `submitForm` and every form action.

#### Scenario: Buttons inside the form
- **WHEN** a consumer writes `<Form v-slot="{ setFieldValue }"><button @click="setFieldValue('email', 'test')" /></Form>`
- **THEN** clicking the button sets the email field to `'test'`

#### Scenario: Disabling a button on a field's state
- **WHEN** a consumer writes `<Form v-slot="{ fields }"><button :disabled="!fields.confirm?.value" /></Form>`
- **THEN** the button is enabled as soon as the `confirm` field has a value

#### Scenario: Disabling a button on a value
- **WHEN** a consumer writes `<Form v-slot="{ values }"><button :disabled="!values.confirm" /></Form>`
- **THEN** the button follows the `confirm` value live

#### Scenario: Submitting from the slot
- **WHEN** a consumer writes `<Form v-slot="{ submitForm }"><button type="button" @click="submitForm()" /></Form>`
- **THEN** clicking it runs the same submit flow as `formRef.submitForm()`

## ADDED Requirements

### Requirement: Optional wrapper element through `as`
`Form.vue` SHALL accept an optional `as` prop. Without it, it SHALL render with no wrapper
element, as before. With it, it SHALL render the fields, the form-level error and the default
slot inside an element of that tag.

#### Scenario: No `as`
- **WHEN** `<Form :schema="schema">` renders
- **THEN** the output has no wrapper element around the fields

#### Scenario: Plain wrapper
- **WHEN** `<Form as="div">` renders and a `type="submit"` button inside it is clicked
- **THEN** everything sits inside one `<div>` and no submit runs

### Requirement: `as="form"` handles native submit
With `as="form"`, `Form.vue` SHALL render `<form novalidate>`, and on its native `submit`
event SHALL call `preventDefault()` and run `submitForm`, unless `isSubmitting` is `true`, in
which case the event SHALL be prevented and ignored.

#### Scenario: Submit button
- **WHEN** `<Form as="form" @submit="submit"><button type="submit">Send</button></Form>` is valid and the button is clicked
- **THEN** `submit` is called with `(values, actions)` and the page does not navigate

#### Scenario: Enter key
- **WHEN** the user presses Enter in a text input inside `<Form as="form">`
- **THEN** the form submits the same way

#### Scenario: Double submit
- **WHEN** the user submits again while an async submit handler is still running
- **THEN** the handler is not called a second time
