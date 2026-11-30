## 1. Implementation
- [x] 1.1 Pass `name` and `id` from `Form.vue` to dispatched components
- [x] 1.2 Add optional `id` to `InputFieldEntry`
- [x] 1.3 Document both props in the components and schema guides

## 2. Verification
- [x] 2.1 Type-check
- [x] 2.2 Verified in the root playground: each `<label for>` targets its `<input>`/`<select>`, ids are `v-0-<path>` and `name` is the full path (e.g. `specialties.0.title`)
