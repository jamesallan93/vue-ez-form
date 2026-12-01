# Handling forms

`<Form>` owns everything about a form's life after it renders: the values, submitting, showing
server errors and resetting. You only write the fields in the schema and a handler for the
submit.

## Form values

You never `v-model` each field yourself. `<Form>` keeps the values and hands them to your
submit handler, already shaped like your schema (groups as nested objects, arrays as real
arrays):

```vue
<template>
  <Form :schema="schema" @submit="onSubmit" v-slot="{ submitForm }">
    <button type="button" @click="submitForm">Sign up</button>
  </Form>
</template>

<script setup lang="ts">
import { Form, type FormSchema } from 'vue-ez-form'
import { string } from 'yup'

const schema: FormSchema = {
  fields: {
    email: { type: 'text', name: 'email', label: 'Email', validate: string().email().required() },
    password: { type: 'text', name: 'password', label: 'Password', validate: string().min(8).required() },
  },
}

function onSubmit(values: Record<string, unknown>) {
  console.log(values) // { email: '...', password: '...' }
}
</script>
```

`<Form>` renders no button of its own. Put yours in the default slot (as above) or anywhere
else and call `submitForm`.

## Reading the form in the default slot

The default slot renders after the fields and receives the form's live state, so a button
can react to what the user typed.

**`values`**, nested like your schema:

```vue
<Form :schema="schema" v-slot="{ values, submitForm }">
  <button type="button" :disabled="!values.confirm" @click="submitForm()">
    Submit
  </button>
</Form>
```

**`fields`**, each field's full state (`value`, `errors`, `touched`, `dirty`, `validating`).
Use it when you need more than the value, like a spinner during an async check:

```vue
<Form :schema="schema" v-slot="{ fields, submitForm }">
  <span v-if="fields.email?.validating">Checking email...</span>
  <button type="button" :disabled="!fields.confirm?.value" @click="submitForm()">
    Submit
  </button>
</Form>
```

`fields` keys are full dotted paths. A field inside an `address` group is
`fields['address.city']`, not `fields.address.city`.

The slot also has `submitForm`, `isSubmitting`, `isValid`, the flat `errors`/`touched`/`dirty`
lookups and every [form action](#formactions).

## Handling submissions

Calling `submitForm` does this, in order:

- Marks the form as submitted, so every field shows its errors from now on, touched or not.
- Validates every field, group, array and the form-level `validate`.
- If everything passes, calls your `@submit` handler with `(values, actions)`.
- If something fails, emits `invalid` with the current [`FormState`](#formstate) and your
  handler never runs.

```vue
<Form :schema="schema" @submit="onSubmit" @invalid="onInvalid" />
```

```ts
function onInvalid(state: FormState) {
  console.log('Fix these first:', state.fields)
}
```

## Native submit

Add `as="form"` and `<Form>` renders a real `<form>`. A `type="submit"` button submits it, and
so does pressing Enter in any text input:

```vue
<Form as="form" :schema="schema" @submit="(values) => submit(values)">
  <button type="submit">Submit</button>
</Form>
```

`<Form>` stops the browser from reloading the page and runs the same flow as `submitForm`.
While a submit is still running, another Enter or click is ignored, so a fast double press
sends one request. The form has `novalidate`, so the browser's own validation popups stay
out of the way of yours.

Without `as`, `<Form>` renders no wrapper element at all, and a `type="submit"` button does
nothing. Any other tag (`as="div"`, `as="section"`) just wraps the form for styling.

::: warning Don't add `.prevent`
Write `@submit="submit"`, not `@submit.prevent="submit"`. On a component, Vue's `.prevent`
calls `preventDefault()` on the handler's first argument, which here is your values object,
so it throws. `<Form>` already prevents the page reload for you.
:::

::: tip Other buttons inside `as="form"`
A `<button>` inside a `<form>` submits by default. Give any button that does something else,
including one that calls `submitForm()` itself, `type="button"`, or it submits twice.
:::

## Submission progress

Return a promise from your handler and `<Form>` waits for it. `isSubmitting` stays `true`
the whole time, so you can disable the button without keeping your own loading flag:

```vue
<Form :schema="schema" @submit="onSubmit" v-slot="{ submitForm, isSubmitting }">
  <button type="button" :disabled="isSubmitting" @click="submitForm">
    {{ isSubmitting ? 'Saving...' : 'Save' }}
  </button>
</Form>
```

```ts
async function onSubmit(values: Record<string, unknown>) {
  await $fetch('/api/register', { method: 'POST', body: values })
}
```

If the handler throws, `isSubmitting` goes back to `false` and the error reaches whoever
called `submitForm`.

## Setting form values

There are three ways to reach the [form actions](#formactions). All three get the same
functions.

**From the default slot**, for buttons inside the form:

```vue
<Form :schema="schema" v-slot="{ setFieldValue, setValues }">
  <button type="button" @click="setFieldValue('email', 'test@example.com')">
    Fill email
  </button>
  <button type="button" @click="setValues({ email: 'test@example.com', password: 'secret12' })">
    Fill both
  </button>
</Form>
```

**From the submit handler**, as its second argument:

```ts
function onSubmit(values: Record<string, unknown>, { setFieldValue }: FormActions) {
  setFieldValue('password', '')
}
```

**From a template ref**, for code outside the form:

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'

const form = useTemplateRef('form')

function prefill() {
  form.value?.setValues({ email: 'me@example.com' })
}
</script>

<template>
  <Form ref="form" :schema="schema" />
  <button type="button" @click="prefill">Use my email</button>
</template>
```

`setFieldValue` behaves as if the user typed the value: it updates `dirty` and validates
like a keystroke would. `setValues` writes values silently, which suits a prefill from
saved data.

## Setting errors manually

Your API will reject things the form can't check on its own, like an email that is already
registered. Put those messages on the right fields with `setErrors`:

```ts
async function onSubmit(values: Record<string, unknown>, { setErrors }: FormActions) {
  try {
    await $fetch('/api/register', { method: 'POST', body: values })
  } catch (error: any) {
    // e.g. { email: 'The email has already been taken.' }
    setErrors(error.data.errors)
  }
}
```

A manual error shows before the field's other errors. It goes away on its own the next time
that field validates, so the message disappears as soon as the user edits the email.
`setFieldError('email', undefined)` removes it sooner.

A key that matches no field still shows: it goes to `formErrors` and renders below the
fields, so a server message never gets lost.

::: tip Error arrays from the server
Many backends send a list per field (`{ email: ['Taken'] }`). `setErrors` takes one string per
field, so map it first:
`setErrors(Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, v[0]])))`.
:::

## Handling resets

`resetForm()` puts every field back to its initial value, clears errors and touched flags,
and forgets the submit attempt. A common place for it is right after a successful save:

```ts
async function onSubmit(values: Record<string, unknown>, { resetForm }: FormActions) {
  await save(values)
  resetForm()
}
```

Pass a [`ResetFormState`](#formactions) to reset to something else. The values you pass
become the new starting point, so `dirty` compares against them from then on:

```ts
resetForm({
  values: { email: 'example@example.com', password: '' },
  touched: { email: true },
  errors: { password: 'Choose a new password' },
})
```

::: warning Changed in 0.0.8
`resetForm` used to take the values directly. Wrap them in `values`:
`resetForm({ email: 'x' })` is now `resetForm({ values: { email: 'x' } })`.
:::

## FormState

`state` (on the template ref) is the live, reactive record the form works from. Every key
under `fields` is the field's full dotted path, like `email`, `address.city` or
`items.0.title`.

```ts
interface FormState {
  // one entry per field: value, errors, touched, dirty, validating
  fields: Record<string, FieldState>
  // errors from a group's validate that belong to no single field
  groupErrors: Record<string, string[]>
  // errors from the form-level validate (or setErrors) that match no field
  formErrors: string[]
  // how many items each array field has right now
  arrayLengths: Record<string, number>
  // errors from an array's own validate
  arrayErrors: Record<string, string[]>
  // true after the first submit, so every error shows
  submitAttempted: boolean
  // true while validating on submit and while your handler runs
  isSubmitting: boolean
  // result of the last full validation
  isValid: boolean
}
```

The default slot and the ref also give you flat lookups, keyed by path, for the common
reads:

```ts
errors: Record<string, string>   // first error of each field that has one
touched: Record<string, boolean>
dirty: Record<string, boolean>
values: Record<string, unknown>  // nested, same shape as your schema
```

## FormActions

These are the functions you get from the default slot, the template ref, and the submit
handler's second argument:

```ts
interface FormActions {
  // set one field, as if the user typed it
  setFieldValue(path: string, value: unknown): void
  // set many fields from a nested object, silently
  setValues(values: Record<string, unknown>): void
  // show an error on a field; undefined removes it
  setFieldError(path: string, message: string | undefined): void
  // setFieldError for many fields at once
  setErrors(errors: Record<string, string | undefined>): void
  // mark a field touched (its errors start showing) or untouched
  setFieldTouched(path: string, touched: boolean): void
  // setFieldTouched for many fields at once
  setTouched(touched: Record<string, boolean>): void
  // back to initial values, or to the state you pass
  resetForm(state?: ResetFormState): void
  // validate everything now; resolves to whether the form is valid
  validate(): Promise<boolean>
}

interface ResetFormState {
  values?: Record<string, unknown>                 // also the new baseline for dirty
  touched?: Record<string, boolean>
  errors?: Record<string, string | undefined>
}
```

The default slot adds `submitForm`, `isSubmitting` and `isValid` next to these. The ref adds
`submitForm`, `state` and `dirtyValues`.

## Next step

See every piece together in the [signup form example](/guide/example-signup.md).
