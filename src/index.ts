export { default as Form } from './components/Form.vue'
export { useFormEngine } from './composables/useFormEngine'
export { createEzForm, defineEzFormConfig, EZFORM_CONFIG, EZFORM_VALUES } from './plugin'
export { distributeColumns } from './utils/columns'

export type {
    ArrayFieldEntry,
    FieldColumns,
    FieldEntry,
    FieldValidator,
    FormSchema,
    GroupFieldEntry,
    InputFieldEntry,
    StaticFieldEntry,
    ValidationContext,
    ValidationTriggers,
} from './types/field'
export type { FieldBinding, FieldState, NativeFieldBinding } from './types/field-state'
export type { FormState } from './types/form-state'
export type {
    FormActions,
    FormEngine,
    FormEngineOptions,
    ResetFormState,
    SubmitHandler,
} from './types/form-engine'
export type { EzFormConfig } from './types/ez-form-config'
