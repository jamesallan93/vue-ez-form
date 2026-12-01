## ADDED Requirements

### Requirement: Input entries accept an optional id
`InputFieldEntry` SHALL accept an optional `id` string that overrides the DOM id passed to
the rendered component.

#### Scenario: Id set in the schema
- **WHEN** an input entry declares `id: 'signup-email'`
- **THEN** the rendered component's `id` prop is `'signup-email'`
