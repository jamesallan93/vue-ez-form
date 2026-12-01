# The Form API

## Props

| Prop | Type | Required |
|---|---|---|
| `schema` | `FormSchema` | yes |
| `componentMap` | `Record<string, Component>` | no, see [Global config](/guide/global-config.md) |
| `initialValues` | `Record<string, unknown>` | no, see [Default values](/guide/default-values.md) |
| `validateOnBlur` | `boolean` | no, see [When validation runs](/guide/validation.md#when-validation-runs) |
| `validateOnChange` | `boolean` | no, see [When validation runs](/guide/validation.md#when-validation-runs) |
| `as` | `string` | no. Unset renders no wrapper; `'form'` renders a `<form>` that submits natively, see [Native submit](/guide/handling-forms.md#native-submit) |

## Events

| Event | Arguments |
|---|---|
| `submit` | `(values, actions)`: the values once everything passes, plus the [form actions](/guide/handling-forms.md#formactions). Return a promise to keep `isSubmitting` true until it settles. |
| `invalid` | `(state)`: the current `FormState`, once something fails |

## Default slot

The default slot renders after the fields. Its props are the
[form actions](/guide/handling-forms.md#formactions) plus `values`, `fields`, `errors`,
`touched`, `dirty`, `isSubmitting`, `isValid` and `submitForm`. See
[Reading the form in the default slot](/guide/handling-forms.md#reading-the-form-in-the-default-slot):

```vue
<Form :schema="schema" @submit="onSubmit" v-slot="{ submitForm, isSubmitting, setFieldValue }">
  <button type="button" @click="setFieldValue('email', 'test@example.com')">Fill email</button>
  <button type="button" :disabled="isSubmitting" @click="submitForm">Submit</button>
</Form>
```

## Exposed (via a template `ref`)

`Form.vue` renders no submit button or any other opinionated UI chrome. You call these
yourself:

```ts
interface FormExposed extends FormActions {
  submitForm(): Promise<void>
  state: FormState           // reactive, read directly in a template
  values: Record<string, unknown>
  dirtyValues: Record<string, unknown> // only the fields whose value differs from its seed
  errors: Record<string, string>       // first error per field, by path
  touched: Record<string, boolean>
  dirty: Record<string, boolean>
}
```

See [Handling forms](/guide/handling-forms.md) for what each action does, with examples.

::: warning Changed in 0.0.8
`resetForm({ email: 'x' })` is now `resetForm({ values: { email: 'x' } })`.
:::

```vue
<script setup lang="ts">
const formRef = ref<InstanceType<typeof Form> | null>(null)
</script>

<template>
  <Form ref="formRef" :schema="schema" />
  <button :disabled="!formRef?.state.fields.confirm?.value" @click="formRef?.submitForm()">
    Submit
  </button>
</template>
```

That example reads `state` directly to gate a submit button on a checkbox's live value.
Buttons inside the form can do the same from the default slot with `fields` or `values`,
without a ref.
No event round-trip needed, since `state` is the same reactive object the engine itself
mutates.

## FieldBinding

```ts
interface FieldBinding<T = unknown> {
  modelValue: T
  error?: string
  'onUpdate:modelValue': (value: T) => void
  onBlur: () => void
}
```

`error` is only populated once a field has been touched (blurred) **or** the form has had
at least one submit attempt. Never on a freshly-rendered, untouched field, even if it's
currently invalid.

`FieldBinding` only ever carries that one field's own value, not the whole form's. If a
component needs to read other fields too (a field whose validity or display depends on a
sibling, say), read the whole form's current `values` with `inject`:

```ts
import { inject } from 'vue'
import { EZFORM_VALUES } from 'vue-ez-form'

const formValues = inject(EZFORM_VALUES) // ComputedRef<Record<string, unknown>> | undefined
// formValues.value.email, formValues.value.shipping.city, etc.
```

## NativeFieldBinding

`FieldBinding` is shaped for a Vue component using `v-model` (`modelValue`/
`onUpdate:modelValue`); it doesn't work spread directly onto a raw `<input>`, since a
native element has no such convention to bind onto. For that, `v-bind` this instead:

```ts
interface NativeFieldBinding<T = unknown> {
  value: T
  name: string
  onInput: (event: Event) => void
  onBlur: () => void
}
```

```vue
<Form :schema="schema">
  <template #email="{ native, binding }">
    <input v-bind="native" />
    <p v-if="binding.error">{{ binding.error }}</p>
  </template>
</Form>
```

Covers text-like inputs only (it reads/writes `.value` as a string, the same way the DOM
itself does). A checkbox, radio, or numeric field needing a real typed value should use
`binding`/`componentMap` on a wrapping component instead, the same way vee-validate's own
`field` slot prop needs its `type` prop to special-case those.

Every `<Form>` instance `provide`s its own `values` under this key, so any descendant
component is reactive to the whole form, not just its own field, and it updates on every
keystroke anywhere in the form. This is why it's `inject`, not a prop EzForm passes to
every dispatched component directly: a component that doesn't declare a prop it's handed
gets it dumped onto its root element as a stray DOM attribute (Vue's default `inheritAttrs`
fallthrough), which would happen to every existing input component the moment EzForm
started passing `values` as a prop whether or not that component cared about it.

A per-field slot override gets it more directly, no `inject` needed, since the slot scope
already hands it over as `values` alongside `field`/`binding`:

```vue
<template #email="{ binding, values }">
  <input :value="binding.modelValue" :disabled="values.sameAsBilling === 'no'" />
</template>
```

## `FormState`

Documented with comments in [Handling forms](/guide/handling-forms.md#formstate). Every
key in `fields`/`groupErrors`/etc. is the full dotted path from the schema root, like
`shipping.address.street` or `specialties.0.title`, never a flat, unqualified name.
