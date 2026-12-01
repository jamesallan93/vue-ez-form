## 1. Types and config
- [x] 1.1 `validateOnBlur`/`validateOnChange` on `EzFormConfig`, `<Form>` props and `InputFieldEntry`, with doc comments
- [x] 1.2 `FormActions` and `SubmitHandler` types; `ResetFormState` type; export them

## 2. Engine
- [x] 2.1 Resolve triggers per field and gate the live chain on change and on blur
- [x] 2.2 `setFieldValue`, `setFieldTouched`, `setTouched`
- [x] 2.3 Manual error source: `setFieldError`, `setErrors`, cleared on the field's next validation, unknown paths to `formErrors`
- [x] 2.4 `resetForm({ values, touched, errors })`
- [x] 2.5 Flat `errors`/`touched`/`dirty` views
- [x] 2.6 Submit passes `(values, actions)` and awaits a returned promise for `isSubmitting`

## 3. Renderer
- [x] 3.1 Trigger props and `onSubmit` prop on `Form.vue`
- [x] 3.2 Scoped default slot with values, flat views, state flags and actions
- [x] 3.3 Expose the same actions and views on the template ref

## 4. Documentation
- [x] 4.1 Form API page: every action, the slot, the ref, the submit handler arguments, flat views, with short examples
- [x] 4.2 Validation page: cross-field validation (form-level `validate`, context functions, live re-validation) and validation triggers, with examples
- [x] 4.3 New "Example: signup form" page: name, email, password and confirm password compared with a form-level schema, the context-function alternative, and API errors shown per field with `setErrors`
- [x] 4.4 Note the `resetForm` signature change (migration line) in the Form API page
- [x] 4.5 Add the new page to the sidebar without losing the unrelated uncommitted edits in `docs/.vuepress/config.js`

## 5. Verification
- [x] 5.1 Type-check in Docker
- [x] 5.2 Engine checks: each trigger level and precedence, every action, manual error clearing, reset shape, async submit `isSubmitting`
- [x] 5.3 Docs build in Docker and the new page renders
