# Nuxt

EzForm has an official Nuxt module, [`@vue-ez-form/nuxt`](https://www.npmjs.com/package/@vue-ez-form/nuxt)
([GitHub](https://github.com/jamesallan93/vue-ez-form-nuxt)). It is a thin wrapper around
this same library, so everything in this guide works the same in Nuxt. The module only
handles the setup for you:

- `<EzForm>` is registered globally, no import needed.
- Your `ez-form.config.ts` is installed app-wide automatically.
- `useFormEngine`, `defineEzFormConfig` and `distributeColumns` are auto-imported.
- Works with server-side rendering: field `id`s are identical on the server and in the
  browser, so forms hydrate without mismatches.

## Install

```bash
npx nuxt module add @vue-ez-form/nuxt
```

This installs the module (and `vue-ez-form` with it) and adds it to `nuxt.config.ts`:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@vue-ez-form/nuxt'],
})
```

## Register your components

Create `ez-form.config.ts` next to your `app.vue` (inside `app/` on Nuxt 4) and map each
field `type` to one of your components. `defineEzFormConfig` is auto-imported:

```ts
// app/ez-form.config.ts
import TextInput from './components/TextInput.vue'

export default defineEzFormConfig({
  components: {
    text: TextInput,
  },
})
```

Your components follow the same [contract](/guide/components.md) as in plain Vue. Use the
`id` and `name` props EzForm passes rather than generating ids yourself (for example with
`Math.random()`), which would differ between the server and the browser.

## Render a form

```vue
<script setup lang="ts">
import type { FormSchema } from 'vue-ez-form'

const schema: FormSchema = {
  fields: {
    name: { type: 'text', name: 'name', label: 'Full name' },
  },
}

const formRef = useTemplateRef('formRef')
</script>

<template>
  <EzForm ref="formRef" :schema="schema" @submit="console.log($event)" />
  <button @click="formRef?.submitForm()">Submit</button>
</template>
```

## Options

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@vue-ez-form/nuxt'],
  ezForm: {
    configPath: '~/ez-form.config', // where your config file lives
    componentName: 'EzForm',        // or false to import `Form` from 'vue-ez-form' yourself
    autoImports: true,              // useFormEngine, defineEzFormConfig, distributeColumns
  },
})
```

| Option | Default | Description |
|---|---|---|
| `configPath` | `'~/ez-form.config'` | File that default-exports your EzForm config. Aliases work and the extension can be left off. |
| `componentName` | `'EzForm'` | Global name for the form component, or `false` to skip registering it. |
| `autoImports` | `true` | Auto-import the `vue-ez-form` helpers. |

The component map lives in its own file instead of `nuxt.config.ts` because Nuxt module
options are serialized at build time and cannot hold Vue components. If the file does not
exist, no global config is installed and each `<EzForm>` uses its own `component-map`
prop.

::: tip
If you create `ez-form.config.ts` while the dev server is running, restart it once so the
module picks the file up. Later edits to the file reload normally.
:::

## Browser-only input components

EzForm itself is safe to render on the server. If one of your input components uses
browser-only APIs (`window`, `document`, some date pickers or rich text editors), name it
`*.client.vue` or wrap the form in `<ClientOnly>`, as with any Nuxt component.
