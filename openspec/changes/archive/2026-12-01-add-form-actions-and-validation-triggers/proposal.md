## Why

EzForm validates on every change and blur with no way to tune it, and the only way to drive a
form from code is the template ref with `setValues`/`resetForm`. Common needs are missing:
setting one field, showing server-side errors on the right fields (e.g. a 422 response),
marking fields touched, resetting from inside the submit handler, and keeping `isSubmitting`
true while an async submit runs. The ideas follow vee-validate's form API, adapted to
EzForm's two binding kinds and per-path state.

The docs also lag behind: the cross-field validation added in `add-cross-field-validation`
has only a short section, and there is no complete example of a real form such as a signup
form that compares two password fields.

## What Changes

- **Validation triggers:** `validateOnBlur` and `validateOnChange` (both default `true`),
  configurable app-wide (`createEzForm`), per `<Form>` (props), and per input field (schema),
  most specific winning. `validateOnChange` covers `update:modelValue` and the native `input`
  event, the only two change paths EzForm has, so there is no separate `validateOnInput` /
  `validateOnModelUpdate`.
- **Form actions:** `setFieldValue`, `setValues`, `setFieldError`, `setErrors`,
  `setFieldTouched`, `setTouched`, `resetForm`, `validate`, exposed on the engine, the
  template ref, and a new scoped default slot of `<Form>`.
- **Manual errors:** `setFieldError`/`setErrors` add errors (e.g. from the API) that show
  under the field and are cleared the next time that field validates.
- **Submit handler:** receives `(values, actions)`. When passed as `@submit`/`onSubmit` and
  it returns a promise, `isSubmitting` stays `true` until it settles.
- **Flat read-only views:** `errors`, `touched`, `dirty` (path → first error / flag), next to
  `values`, on the slot and the ref.
- **BREAKING** `resetForm(values?)` becomes `resetForm(state?)` with
  `state = { values?, touched?, errors? }`. A bare values object can't be told apart from
  that shape (a field could be named `values`), and 0.0.x is the cheapest time to change.
- **Docs:** every form change from `add-cross-field-validation` and this change gets simple,
  example-driven documentation, including a complete signup form example.

## Capabilities

### Modified Capabilities
- **form-engine**: validation triggers, actions, manual errors, async submit, new reset shape.
- **form-renderer**: trigger props, scoped default slot, submit handler arguments, ref API.
- **field-schema**: per-field `validateOnBlur`/`validateOnChange`.
- **documentation** (new): what the guide must cover and how.

## Impact

- Affected code: `src/composables/useFormEngine.ts`, `src/components/Form.vue`,
  `src/types/*.ts`, `src/plugin.ts`, `src/index.ts`, `docs/guide/*`, `docs/.vuepress/config.js`
  (sidebar; it has unrelated uncommitted edits that must be kept).
- Breaking: only the `resetForm` argument shape. Called out in the release notes.
