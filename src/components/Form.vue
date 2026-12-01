<template>
  <DefineFieldRenderer v-slot="{ field, fieldKey, containerCols }">
    <!-- group: recurse into children, show group-level error if any -->
    <div v-if="'fields' in field" :class="field.class">
      <template v-for="(child, childKey) in field.fields" :key="childKey">
        <ReuseFieldRenderer
          :field="child"
          :field-key="joinFieldKey(fieldKey, String(childKey))"
          :container-cols="distributeColumns(Object.keys(field.fields).length)"
        />
      </template>
      <div v-if="engine.state.groupErrors[fieldKey]?.length">
        {{ engine.state.groupErrors[fieldKey]?.[0] }}
      </div>
    </div>

    <!-- array: repeat the items template once per current length -->
    <div v-else-if="'items' in field">
      <slot
        :name="fieldKey"
        :field="field"
        :values="engine.values"
        :length="engine.state.arrayLengths[fieldKey] ?? 0"
        :add="(value?: unknown) => engine.addArrayItem(fieldKey, value)"
        :remove="(index: number) => engine.removeArrayItem(fieldKey, index)"
        :insert="(index: number, value?: unknown) => engine.insertArrayItem(fieldKey, index, value)"
        :prepend="(value?: unknown) => engine.prependArrayItem(fieldKey, value)"
        :swap="(indexA: number, indexB: number) => engine.swapArrayItems(fieldKey, indexA, indexB)"
        :move="(fromIndex: number, toIndex: number) => engine.moveArrayItem(fieldKey, fromIndex, toIndex)"
        :update="(index: number, value: unknown) => engine.updateArrayItem(fieldKey, index, value)"
        :replace="(items: unknown[]) => engine.replaceArray(fieldKey, items)"
      >
        <template v-for="index in arrayIndices(engine.state.arrayLengths[fieldKey] ?? 0)" :key="index">
          <ReuseFieldRenderer :field="field.items" :field-key="`${fieldKey}.${index}`" />
          <button type="button" @click="engine.removeArrayItem(fieldKey, index)">Remove</button>
        </template>
        <button type="button" @click="engine.addArrayItem(fieldKey)">Add</button>
        <div v-if="engine.state.arrayErrors[fieldKey]?.length">
          {{ engine.state.arrayErrors[fieldKey]?.[0] }}
        </div>
      </slot>
    </div>

    <!-- static: visual only, overridable via the same per-field slot convention as inputs -->
    <slot v-else-if="'tag' in field" :name="fieldKey" :field="field" :values="engine.values">
      <component :is="field.tag">{{ field.content }}</component>
    </slot>

    <!-- input: dispatch to the user's component -->
    <slot
      v-else
      :name="fieldKey"
      :field="field"
      :binding="engine.getFieldBinding(fieldKey)"
      :native="engine.getNativeFieldBinding(fieldKey)"
      :values="engine.values"
    >
      <component
        :is="resolvedComponentMap[field.type]"
        v-bind="{ ...field.fieldProps, ...engine.getFieldBinding(fieldKey) }"
        :label="field.label"
        :required="field.required"
        :description="field.description"
        :placeholder="field.placeholder"
        :columns="field.columns ?? containerCols"
        :name="fieldKey"
        :id="field.id ?? `${formId}-${fieldKey}`"
      />
    </slot>
  </DefineFieldRenderer>

  <DefineFormBody>
    <slot name="header" />

    <slot name="fields">
      <template v-for="(field, key) in schema.fields" :key="key">
        <ReuseFieldRenderer :field="field" :field-key="String(key)" />
      </template>
    </slot>

    <!-- form-level error: a FormSchema.validate issue that matched no field -->
    <div v-if="engine.state.formErrors.length">
      {{ engine.state.formErrors[0] }}
    </div>

    <!-- default slot: buttons and anything else that needs the form's state or actions -->
    <slot v-bind="slotScope" />
  </DefineFormBody>

  <!-- `as` set: one wrapper element; `as="form"` also handles native submit -->
  <component
    :is="as"
    v-if="as"
    :novalidate="as === 'form' || undefined"
    v-on="as === 'form' ? { submit: onNativeSubmit } : {}"
  >
    <ReuseFormBody />
  </component>
  <ReuseFormBody v-else />
</template>

<script setup lang="ts">
import { computed, inject, provide, useId, type Component } from 'vue'
import { useFormEngine } from '../composables/useFormEngine'
import { distributeColumns } from '../utils/columns'
import { EZFORM_CONFIG, EZFORM_VALUES } from '../plugin'
import type { FieldEntry, FormSchema } from '../types/field'
import type { FormState } from '../types/form-state'
import type { SubmitHandler } from '../types/form-engine'
import { createReusableTemplate } from '@vueuse/core'

interface FormProps {
  /** The fields to render and validate. */
  schema: FormSchema
  /** Per-form component map, merged over the app-wide one from `createEzForm`. */
  componentMap?: Record<string, Component>
  /** Starting values, shaped like `values`. */
  initialValues?: Record<string, unknown>
  /** Validate when a field loses focus. Overrides the app config; a field's own setting wins. */
  validateOnBlur?: boolean
  /** Validate while the value changes. Overrides the app config; a field's own setting wins. */
  validateOnChange?: boolean
  /**
   * Called with `(values, actions)` after a valid submit; use it as `@submit`. Declared as a
   * prop (not an emit) so the form can await it and keep `isSubmitting` true meanwhile.
   */
  onSubmit?: SubmitHandler
  /**
   * Wraps the form in an element of this tag. Unset (the default) renders no wrapper.
   * `'form'` renders `<form novalidate>` so a `type="submit"` button or Enter submits.
   */
  as?: string
}

// The `= undefined` defaults stop Vue from casting an absent boolean prop to `false`, so an
// unset prop falls through to the app config instead of overriding it.
const {
  schema,
  componentMap,
  initialValues,
  validateOnBlur = undefined,
  validateOnChange = undefined,
  onSubmit,
  as,
} = defineProps<FormProps>()

const globalConfig = inject(EZFORM_CONFIG, undefined)

// Prefix for each field's default `id`, unique per <Form> instance so two forms on one page
// never collide. `useId` yields the same value on the server and in the browser, so the
// ids survive hydration (unlike Math.random()).
const formId = useId()

// Local prop entries win per type key, so a single form can override or extend the
// app-wide map without needing to repeat the whole thing.
const resolvedComponentMap = computed<Record<string, Component>>(() => ({
  ...globalConfig?.components,
  ...componentMap,
}))

const emit = defineEmits<{
  (e: 'invalid', state: FormState): void
}>()

const engine = useFormEngine(schema, {
  initialValues,
  validateOnBlur: validateOnBlur ?? globalConfig?.validateOnBlur,
  validateOnChange: validateOnChange ?? globalConfig?.validateOnChange,
})

const submitForm = engine.handleSubmit(
  (values, actions) => onSubmit?.(values, actions),
  (state) => emit('invalid', state),
)

/** Everything the default slot and the template ref share. */
const actions = {
  setFieldValue: engine.setFieldValue,
  setValues: engine.setValues,
  setFieldError: engine.setFieldError,
  setErrors: engine.setErrors,
  setFieldTouched: engine.setFieldTouched,
  setTouched: engine.setTouched,
  resetForm: engine.resetForm,
  validate: engine.validate,
}

/**
 * Native submit of `<Form as="form">`: stop the page navigating, then run the normal submit
 * flow. A second submit while one is still running (fast double Enter/click) is dropped.
 */
function onNativeSubmit(event: Event) {
  event.preventDefault()
  if (engine.state.isSubmitting) return
  void submitForm()
}

const slotScope = computed(() => ({
  values: engine.values,
  fields: engine.state.fields,
  errors: engine.errors,
  touched: engine.touched,
  dirty: engine.dirty,
  isSubmitting: engine.state.isSubmitting,
  isValid: engine.state.isValid,
  submitForm,
  ...actions,
}))

const values = computed(() => engine.values)

// Lets any descendant component (one dispatched via componentMap, or one rendered inside
// a custom per-field slot, at any depth) read the whole form's current values with
// inject(EZFORM_VALUES), without forcing every single component to declare an unused
// 'values' prop just to avoid it falling through as a stray DOM attribute. The per-field
// slot scope also hands it over directly as `values`, for a destructure instead of inject.
provide(EZFORM_VALUES, values)

defineExpose({
  submitForm,
  ...actions,
  state: engine.state,
  values,
  dirtyValues: computed(() => engine.dirtyValues),
  errors: computed(() => engine.errors),
  touched: computed(() => engine.touched),
  dirty: computed(() => engine.dirty),
})

/** 0-based indices for a v-for over an array field's current length. */
function arrayIndices(length: number): number[] {
  return Array.from({ length }, (_, i) => i)
}

/** Builds a child's full dotted path from its parent's, matching the engine's own path keys. */
function joinFieldKey(parent: string, child: string): string {
  return parent ? `${parent}.${child}` : child
}

// The body is defined once and reused, so it renders the same with or without the `as` wrapper.
const [DefineFormBody, ReuseFormBody] = createReusableTemplate()

const [DefineFieldRenderer, ReuseFieldRenderer] = createReusableTemplate<{
  field: FieldEntry
  fieldKey: string
  containerCols?: number
}>()
</script>

<style scoped></style>
