# Example: signup form

A signup form with name, email, password and a confirmation that must match the password.
It uses yup, but any [Standard Schema](/guide/validation.md) library works the same way.

The example assumes a `text` component in your
[global config](/guide/global-config.md) that passes `fieldProps.type` on to its `<input>`.

## The form

```vue
<script setup lang="ts">
import { Form, type FormActions, type FormSchema } from 'vue-ez-form'
import { object, ref, string } from 'yup'

const schema: FormSchema = {
  fields: {
    name: { type: 'text', name: 'name', label: 'Full name' },
    email: { type: 'text', name: 'email', label: 'Email' },
    password: {
      type: 'text',
      name: 'password',
      label: 'Password',
      fieldProps: { type: 'password' },
    },
    password_confirmation: {
      type: 'text',
      name: 'password_confirmation',
      label: 'Confirm password',
      fieldProps: { type: 'password' },
    },
  },
  // One schema for the whole form, so ref('password') can see the password field.
  validate: object({
    name: string().required('Enter your name'),
    email: string().email('Enter a valid email').required('Enter your email'),
    password: string().min(8, 'Use at least 8 characters').required('Choose a password'),
    password_confirmation: string()
      .oneOf([ref('password')], 'Passwords must match')
      .required('Confirm your password'),
  }),
}

async function onSubmit(values: Record<string, unknown>, { setErrors, resetForm }: FormActions) {
  try {
    await $fetch('/api/register', { method: 'POST', body: values })
    resetForm()
  } catch (error: any) {
    // The API answers 422 with { errors: { email: ['The email has already been taken.'] } }
    const errors = error.data?.errors ?? {}
    setErrors(Object.fromEntries(Object.entries(errors).map(([key, messages]) => [key, (messages as string[])[0]])))
  }
}
</script>

<template>
  <Form as="form" :schema="schema" @submit="onSubmit" v-slot="{ isSubmitting }">
    <button type="submit" :disabled="isSubmitting">
      {{ isSubmitting ? 'Creating account...' : 'Create account' }}
    </button>
  </Form>
</template>
```

`as="form"` makes it a real `<form>`, so pressing Enter in any field submits it, and the
browser's password manager recognises the signup. `$fetch` is Nuxt's; use `fetch` or axios
outside Nuxt.

## What happens as the user types

1. The user fills in the password and tabs to the confirmation. Nothing is red yet, because
   a field only shows errors after it has been touched.
2. They type `secret12` in the confirmation and leave it. Both match, so no error.
3. They go back and change the password to `secret123`. The confirmation shows
   "Passwords must match" straight away. They never touched it again; the form re-checks it
   because the rule depends on the password.
4. They fix the confirmation and the error clears while they type.
5. They submit. The email is taken, so the API answers with an error and `setErrors` puts it
   under the email field. It disappears once they edit the email.

## Without a whole-form schema

If you prefer rules on each field, use a function for the comparison. It receives the
whole form's values as its second argument:

```ts
password_confirmation: {
  type: 'text',
  name: 'password_confirmation',
  label: 'Confirm password',
  fieldProps: { type: 'password' },
  validate: [
    string().required('Confirm your password'),
    (value, { values }) => value === values.password || 'Passwords must match',
  ],
},
```

This version also re-checks live when the password changes. The form notices that the
function read `values.password` and runs it again whenever the password changes.

::: warning A ref on a single field doesn't work
`validate: string().oneOf([ref('password')])` on the confirmation field alone always fails.
A schema on one field only ever receives that field's value, so `ref('password')` is
`undefined`. Put the rule in the form-level `validate` (as above) or use a function.
:::

## Checking only on blur

Typing feedback can feel noisy on a short form. Turn change validation off for this form and
it checks each field when the user leaves it, then everything on submit:

```vue
<Form as="form" :schema="schema" :validate-on-change="false" @submit="onSubmit" />
```

See [when validation runs](/guide/validation.md#when-validation-runs) for the app-wide and
per-field versions.
