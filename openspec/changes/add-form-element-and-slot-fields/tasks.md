## 1. Implementation
- [x] 1.1 Add `fields` to the default slot scope
- [x] 1.2 Add the `as` prop: no wrapper when unset, `<component :is="as">` when set
- [x] 1.3 For `as="form"`: `novalidate`, native submit prevented and routed to `submitForm`, ignored while `isSubmitting`
- [x] 1.4 Doc comments on the new prop

## 2. Documentation (each possibility on its own page)
- [x] 2.1 Handling forms: slot examples for `values` (disable a button on `values.confirm`), `fields` (disable on `fields.confirm?.value`, spinner on `validating`), and `submitForm` from the slot
- [x] 2.2 Handling forms: new "Native submit" section with `<Form as="form" @submit="submit">` and `<button type="submit">`, Enter-to-submit, the double-submit guard, and a warning that `@submit.prevent` throws
- [x] 2.3 Handling forms: tip that a button calling `submitForm` inside `as="form"` must be `type="button"`
- [x] 2.4 Form API: `as` in the props table, `fields` in the default slot props, the template-ref button example kept as the third way
- [x] 2.5 Slots page: link the default slot to Handling forms
- [x] 2.6 Signup example: use `as="form"` with a `type="submit"` button

## 3. Verification
- [x] 3.1 Type-check in Docker
- [x] 3.2 Checks: slot `fields` updates live; no wrapper without `as`; `as="form"` submits on a submit button and on Enter, prevents navigation, ignores a second submit while submitting; `as="div"` does not submit
- [x] 3.3 Docs build in Docker and every example above renders on its page
