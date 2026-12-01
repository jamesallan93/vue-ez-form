## Why

The default slot of `<Form>` gives `values` and `submitForm`, but not each field's full state,
so a button can't react to a field's `errors`, `touched` or `validating` without a template
ref. `<Form>` also renders no element of its own, so a `<button type="submit">` and pressing
Enter in an input do nothing: every form needs a click handler calling `submitForm`.

## What Changes

- The default slot also passes `fields`: `state.fields`, each field's `FieldState` keyed by
  its full dotted path.
- New `as` prop. Without it `<Form>` renders exactly as today (no wrapper element).
  `as="form"` renders `<form novalidate>`: a native submit (submit button or Enter) runs the
  form's submit flow, with `preventDefault` handled by `<Form>`, and a submit while
  `isSubmitting` is true is ignored. Any other tag renders as a plain wrapper.
- Docs show every way to use the slot and to submit, each on the page it belongs to,
  including the warning that `@submit.prevent` on `<Form>` throws.

## Capabilities

### Modified Capabilities
- **form-renderer**: `fields` slot prop, `as` prop and native submit.
- **documentation**: slot and submit possibilities, `.prevent` warning, signup example uses `as="form"`.

## Impact

- Affected code: `src/components/Form.vue`, docs pages `handling-forms.md`, `form-api.md`,
  `example-signup.md`, `slots.md`.
- Not breaking: `as` is opt-in and `fields` is a new slot prop.
