## Why

A field cannot validate against another field's value today. A function validator receives
only its own value, and a Standard Schema validator is called with only its own value (the
Standard Schema interface has no channel for sibling values, so `yup.ref('password')` on a
single field always resolves to `undefined`). The only workaround is wrapping fields in a
group, which nests the submitted values and only runs on submit. Typing in one field also
never re-validates the fields that depend on it.

## What Changes

- **Validator context (option A):** a function validator receives a second argument,
  `{ values, parent, path }`: the whole form's values, the object holding the validated
  entry (its siblings), and its own dotted path. Existing one-argument functions keep working.
- **Form-level validation (option C):** `FormSchema` accepts `validate`, run against the
  whole form's values. Each issue is routed by its full `path` to the matching field; issues
  with no matching field land in the new `FormState.formErrors`. A whole-form `yup.object`,
  `z.object`, etc. works unchanged, with values staying flat.
- **Live re-validation:** when a field's value changes (or it blurs), the engine also
  re-runs every validator that read that value through the context (tracked automatically),
  plus the group, array, and form-level validators above it. Each only runs once the user
  has interacted with it (touched, or a submit was attempted), so nothing flashes early.
- Cross-field errors from groups and the form are kept apart from a field's own errors, so
  any one validator re-running never wipes or duplicates another's errors.
- Group issues are routed by their full path (not only `path[0]`), so a nested child gets
  its error.
- No library-specific code: the engine still only talks Standard Schema or plain functions.

## Capabilities

### Modified Capabilities
- **form-engine**: validator context, form-level validation, live dependent re-validation.
- **field-schema**: function validator signature, `FormSchema.validate`.
- **form-renderer**: renders form-level errors.

## Impact

- Affected code: `src/composables/useFormEngine.ts`, `src/types/field.ts`,
  `src/types/form-state.ts`, `src/components/Form.vue`, `src/index.ts`, docs.
- Not breaking. New optional schema key, new optional validator argument, new state key.
