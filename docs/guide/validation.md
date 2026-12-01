# Bring your own validation

A field (or group, or array)'s `validate` accepts:

```ts
type FieldValidator =
  | StandardSchemaV1              // zod, valibot, arktype, yup 1.6+, ...
  | ((value: unknown, context: ValidationContext) => string | true)
```

Or an array of either, run in order with the **first failure winning** (later validators
in the chain never run once one fails).

```ts
validate: [requiredCheck, formatCheck] // formatCheck only runs if requiredCheck passes
```

## Standard Schema libraries need no adapter

[Standard Schema](https://standardschema.dev) is a small, shared interface
(`schema['~standard'].validate(value)`) that several validation libraries implement
natively. If a library implements it, its schema objects work directly as `validate`.
EzForm calls `~standard.validate`, awaits it if it's async, and maps whatever comes back.

```ts
import { z } from 'zod'
validate: z.string().email('Invalid email address')
```

```ts
import { string } from 'yup'
// yup 1.6+ implements '~standard' natively, confirmed: `'~standard' in yup.string()` is `true`
validate: string().email('Invalid email address').required('Email is required')
```

Valibot and arktype schemas work the same way, directly, with zero EzForm-specific code.

## A plain function

```ts
validate: (value) => (value ? true : 'Required')
```

Return `true` for success, or a single error message string for failure. This is the
escape hatch for a one-off rule that doesn't need a whole schema library.

::: warning Must be synchronous
A plain function is *not* awaited. Only a Standard Schema object's `validate` is. If you
need async validation (an API call, say), use a Standard Schema object (most libraries
support async refinements), not a plain function that returns a `Promise`.
:::

## Cross-field validation

Rules like "confirm password must match password" need another field's value. There are
two ways, and neither needs a group, so your values stay flat.

### One schema for the whole form

Put your library's object schema on the form itself with `FormSchema.validate`. It runs
against the whole form's values, so the library's own cross-field features (`yup.ref`,
zod's `.refine` with a `path`, ...) work exactly as they do outside EzForm:

```ts
import { object, ref, string } from 'yup'

const schema: FormSchema = {
  fields: {
    password: { type: 'text', name: 'password', label: 'Password' },
    password_confirmation: { type: 'text', name: 'password_confirmation', label: 'Confirm password' },
  },
  validate: object({
    password: string().min(8).required(),
    password_confirmation: string()
      .oneOf([ref('password')], 'Passwords must match')
      .required(),
  }),
}
```

Each issue lands on the field at its `path` (here, `password_confirmation`). An issue with no
path, or one that matches no field, goes to `state.formErrors` and is shown below the fields.
You can still give individual fields their own `validate` too; both sets of errors show.

### A function that reads other values

A plain function validator gets a second argument:

```ts
interface ValidationContext {
  values: Record<string, unknown> // the whole form's current values
  parent: unknown                 // the object holding this entry (its siblings)
  path: string                    // this entry's full dotted path
}
```

```ts
password_confirmation: {
  type: 'text',
  name: 'password_confirmation',
  validate: [
    string().required(),
    (value, { values }) => value === values.password || 'Passwords must match',
  ],
}
```

Inside an array item, use `parent` to compare with the same row's sibling:
`(value, { parent }) => value === (parent as { password?: string }).password || 'Must match'`.

### It validates live

You don't wire up dependencies. The engine notes which values each function validator read
and re-runs it when one of them changes, so editing `password` re-checks
`password_confirmation` immediately. Form-level, group-level and array-level validators
re-run on every change under them. To avoid flashing errors early, a field only re-runs
once it has been touched (or after a submit attempt), and a group, array or the form only
once something inside it has been touched.

For a full, working form built this way, see the
[signup form example](/guide/example-signup.md).

::: warning A field-level schema can't see other fields
`validate: string().oneOf([ref('password')])` on the confirmation field *alone* does not
work: Standard Schema passes a schema only its own value, so `ref('password')` is always
`undefined`. EzForm deliberately doesn't special-case any library to work around that. Use
the form-level `validate` or a context function instead.
:::

## When validation runs

By default a field validates when its value changes and when it loses focus. Two options
change that:

| Option | Default | Runs validation on |
|---|---|---|
| `validateOnChange` | `true` | every value change (`update:modelValue`, or the native `input` event) |
| `validateOnBlur` | `true` | the field losing focus |

Set them in three places. The most specific one you set wins:

```ts
// 1. App-wide, in your config
createEzForm({ components, validateOnChange: false })
```

```vue
<!-- 2. One form -->
<Form :schema="schema" :validate-on-change="false" />
```

```ts
// 3. One field: an email availability check that calls your API only on blur
email: {
  type: 'text',
  name: 'email',
  validate: emailIsFreeSchema,
  validateOnChange: false,
}
```

A few rules hold whatever you pick:

- Submit always validates everything.
- Blur always marks the field touched, even with `validateOnBlur: false`.
- These options decide when validation runs. Errors still only show once a field is touched
  or the form was submitted.
- With `validateOnChange: false`, typing in the password no longer re-checks the
  confirmation either; that happens on blur.

## The one real gotcha: vee-validate's `toTypedSchema()`

vee-validate is a full alternative form library with its own field/state layer
(`<VeeField>`, `useField`). **Don't use that layer with EzForm.** EzForm's own engine is
the sole owner of a field's value/error/touched state (see
[Introduction](/guide/README.md)); registering the same field with vee-validate's
`<VeeField>` *too* creates two separate, un-synced sources of truth for the same field.

If you already have yup/zod schemas written for vee-validate's own `toTypedSchema()`
helper, know that **its return value is not Standard-Schema compliant**, verified
directly against the installed package:

```ts
import { toTypedSchema } from '@vee-validate/yup'
import { string } from 'yup'

toTypedSchema(string().email())
// => { __type: 'VVTypedSchema', parse, cast, describe }, no '~standard' property
```

So you can't hand that object to EzForm's `validate` as-is. Two ways out:

1. **Usually simplest**: skip `toTypedSchema()` entirely and pass the yup/zod schema
   directly; it's already Standard-Schema compliant on its own.
2. If you specifically want vee-validate's own typed-schema wrapper, write a small adapter
   around its `TypedSchema.parse()` method:

   ```ts
   import type { TypedSchema } from 'vee-validate'
   import type { StandardSchemaV1 } from '@standard-schema/spec'

   function veeTypedSchema(schema: TypedSchema): StandardSchemaV1 {
     return {
       '~standard': {
         version: 1,
         vendor: 'vee-validate',
         async validate(value: unknown) {
           const result = await schema.parse(value)
           if (!result.errors.length) return { value: result.value }
           return { issues: result.errors.flatMap((e) => e.errors.map((message) => ({ message }))) }
         },
       },
     }
   }
   ```

Either way, vee-validate's `<VeeField>`/`useField` is never involved. Only its validation
*logic*, if you want it.
