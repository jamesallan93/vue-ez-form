## Context

The engine already re-validates dependents live (`revalidateAfterChange`) and keeps a field's
own errors apart from group/form errors (`ownErrors`, `crossErrors`). This change builds on
both instead of adding a parallel path.

## Decisions

### Two trigger flags, not four
vee-validate separates `input`, `change` and `update:modelValue`. EzForm's component binding
only emits `update:modelValue` and `blur`; its native binding only listens to `input` and
`blur`. So `validateOnChange` (value changed, by either path) and `validateOnBlur` cover every
case. Resolution, first defined wins: field entry, `<Form>` prop, plugin config, `true`.

A disabled trigger skips the whole live chain for that event (the field, its dependents,
ancestor groups/arrays, the form). Blur still marks the field touched. Submit always runs
`validateAll`. Triggers decide when validation runs; when errors show (touched or submit
attempted) is unchanged.

### Manual errors are one more error source
`setFieldError(path, message)` stores the message under a `manual` source for that field, kept
apart from own and cross-field errors and shown first. It is cleared when the field validates
again (its own trigger or a submit), so a stale server error disappears once the user edits
the value. `setFieldError(path, undefined)` clears it immediately. A path that names no field
goes to `formErrors`, so a server error for an unknown key is never silently dropped.
Setting an error marks nothing touched; the caller decides (an API error after submit is
already visible because `submitAttempted` is `true`).

### Async submit through a prop
Vue cannot await an emitted event. `Form.vue` declares `onSubmit` as a prop (so `@submit`
still works in templates) and awaits it if it returns a promise; `isSubmitting` stays `true`
until it settles, and a thrown error is re-thrown after resetting `isSubmitting`. The
`invalid` event stays an emit.

### Flat views are derived, not stored
`errors`, `touched`, `dirty` are computed from `state.fields`; `state` keeps its per-path
records, so nothing existing breaks.

### resetForm shape
`resetForm({ values?, touched?, errors? })`: `values` replaces the reset target (same
precedence as before when a path is missing), `touched` and `errors` seed those flags/manual
errors after the reset. Breaking by design (see proposal).

## Risks

- Disabling `validateOnChange` also stops live dependent checks while typing; documented.
- Manual errors on array paths move with their row, like other bookkeeping (`remapValidation`).
