## Decisions

### `as` is opt-in
A `<form>` by default would change every existing form's DOM (block element, CSS) and nest
forms for anyone who already wraps `<Form>` in their own `<form>`, which is invalid HTML.
Opt-in keeps current output unchanged and makes the native-submit behavior visible in the
template. Cost: a `type="submit"` button does nothing without `as="form"`; the docs say so.

### Rendering
The fields, form-level error and default slot render inside `<component :is="as">` when `as`
is set, and as today (no wrapper) when it isn't. Only `as="form"` gets `novalidate` (EzForm
validates, the browser's own bubbles would compete) and a `submit` listener that calls
`preventDefault()` and then `submitForm`, unless `isSubmitting` is true.

### `.prevent` can't be supported
On a component, Vue's `.prevent` modifier calls `preventDefault()` on the handler's first
argument. `<Form>`'s submit handler gets `values`, a plain object, so `@submit.prevent` throws
a TypeError. `<Form>` already prevents the native submit itself; the docs tell users to write
`@submit="handler"`.

### `fields` is the live state
`fields` is `state.fields` itself (reactive, read-only by convention), so a slot sees
`validating` and per-field errors without a copy. Keys are dotted paths:
`fields['address.city']`, not `fields.address.city`.
