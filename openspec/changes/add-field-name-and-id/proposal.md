## Why

Accessible field components need an `id` to link `<label for>` to the input, and form
components often need `name` for the native attribute. Today neither reaches the rendered
component unless the schema repeats them in `fieldProps`. Components work around it by
generating ids with `Math.random()`, which differs between server and browser and breaks
hydration in SSR apps such as Nuxt.

## What Changes

- `Form.vue` passes `name` (the field's full dotted path, the same value the native binding
  uses) and `id` to every dispatched input component.
- The default `id` is `${useId()}-${fieldPath}`: unique per `<Form>` instance and stable
  across server rendering and hydration.
- `InputFieldEntry` gains an optional `id` to override the default.

## Capabilities

### Modified Capabilities
- **form-renderer**: dispatched components receive `name` and `id`.
- **field-schema**: input entries accept an optional `id`.

## Impact

- Affected code: `src/components/Form.vue`, `src/types/field.ts`, docs.
- Not breaking. Components that don't declare `name`/`id` receive them as fallthrough
  attributes on their root element.
