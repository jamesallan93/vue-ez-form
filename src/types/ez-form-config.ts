import type { Component } from 'vue'
import type { ValidationTriggers } from './field'

/**
 * App-wide EzForm configuration, installed once via the `createEzForm` plugin. Its
 * `validateOnBlur`/`validateOnChange` are the defaults for every form and field.
 */
export interface EzFormConfig extends ValidationTriggers {
    /** Maps a field's `type` string to the component that renders it, e.g. `'text': TextInput`. */
    components: Record<string, Component>
}
