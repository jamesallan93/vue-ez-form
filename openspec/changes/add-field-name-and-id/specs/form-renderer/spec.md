## ADDED Requirements

### Requirement: Dispatched components receive name and id
`Form.vue` SHALL pass each dispatched input component a `name` prop equal to the field's
full dotted path, and an `id` prop equal to the schema entry's `id` when set, otherwise a
value unique per `<Form>` instance that is identical in server rendering and hydration.

#### Scenario: Label linked to input
- **WHEN** a component renders `<label :for="id">` and `<input :id="id">`
- **THEN** the label targets that field's input, and no two fields on the page share an id

#### Scenario: Server-rendered form hydrates without mismatch
- **WHEN** a form is rendered on the server and hydrated in the browser
- **THEN** every field's `id` is the same in both renders

#### Scenario: Explicit id
- **WHEN** a schema entry sets `id: 'signup-email'`
- **THEN** the component receives `id="signup-email"`
