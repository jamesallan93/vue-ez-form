## MODIFIED Requirements

### Requirement: Imperative access via template ref, no bundled submit UI
`Form.vue` SHALL expose via `defineExpose`: `submitForm`, `state`, `values`, `dirtyValues`,
the flat `errors`/`touched`/`dirty` views, and every form action (`setFieldValue`,
`setValues`, `setFieldError`, `setErrors`, `setFieldTouched`, `setTouched`, `resetForm`,
`validate`). `Form.vue` SHALL NOT render its own submit button or any other opinionated UI chrome.

#### Scenario: Triggering submit from an external button
- **WHEN** a consumer renders `<button @click="formRef.submitForm()">` outside `<Form>`
- **THEN** that call runs the same submit flow as an internal trigger would

#### Scenario: Setting errors through the ref
- **WHEN** a consumer calls `formRef.setErrors({ email: 'Taken' })`
- **THEN** the email field shows `'Taken'`

## ADDED Requirements

### Requirement: The default slot exposes form state and actions
`Form.vue` SHALL render a scoped default slot, after the fields and form-level error, whose
scope holds `values`, `errors`, `touched`, `dirty`, `isSubmitting`, `isValid`, `submitForm`
and every form action.

#### Scenario: Buttons inside the form
- **WHEN** a consumer writes `<Form v-slot="{ setFieldValue }"><button @click="setFieldValue('email', 'test')" /></Form>`
- **THEN** clicking the button sets the email field to `'test'`

### Requirement: Validation trigger props
`Form.vue` SHALL accept `validateOnBlur` and `validateOnChange` props, passed to the engine as
the form-level setting, and `EzFormConfig` SHALL accept the same keys as the app-wide setting.

#### Scenario: App-wide blur-only validation
- **WHEN** `createEzForm({ components, validateOnChange: false })` is installed
- **THEN** every form validates on blur and submit only, unless a form or field overrides it

### Requirement: Submit listener receives actions and is awaited
`Form.vue` SHALL accept the submit handler as an `onSubmit` prop (so `@submit` works), call
it with `(values, actions)`, and await it when it returns a promise, keeping `isSubmitting`
true meanwhile.

#### Scenario: Reset inside the submit handler
- **WHEN** `<Form @submit="(values, { resetForm }) => { save(values); resetForm() }">` is submitted validly
- **THEN** the handler gets the values and resetting from inside it works
