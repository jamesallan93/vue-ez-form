## 1. Implementation
- [x] 1.1 Add `ValidationContext` and the two-argument function validator type
- [x] 1.2 Add `FormSchema.validate` and `FormState.formErrors`
- [x] 1.3 Pass context to function validators and record which values they read
- [x] 1.4 Keep own and cross-field errors separate; route issues by full path
- [x] 1.5 Run form-level validation in `validateAll` and include it in `isValid`
- [x] 1.6 Re-validate dependents, ancestor groups/arrays and the form on change and blur
- [x] 1.7 Render `formErrors` in `Form.vue`
- [x] 1.8 Document cross-field validation

## 2. Verification
- [x] 2.1 Type-check
- [x] 2.2 Engine scenarios: context match/mismatch while typing, untouched dependent stays quiet, form-level yup schema, array item `parent`, nested group routing, reset
