import type { FormState } from './form-state'
import type { ValidationTriggers } from './field'

/**
 * What `resetForm` resets to. Every key is optional; with no argument the form goes back to
 * its initial values with nothing touched and no errors.
 */
export interface ResetFormState {
  /**
   * The values to reset to, shaped like `values`. They also become the new baseline that
   * `dirty` compares against. A missing path falls back to the field's default value.
   */
  values?: Record<string, unknown>
  /** Touched flags to set after the reset, keyed by field path (e.g. `{ email: true }`). */
  touched?: Record<string, boolean>
  /** Errors to show after the reset, keyed by field path, same as `setErrors`. */
  errors?: Record<string, string | undefined>
}

/**
 * Everything you can do to a form from code. Available on the engine, on the `<Form>`
 * template ref, in `<Form>`'s default slot, and as the submit handler's second argument.
 * Field paths are full dotted paths, e.g. `email`, `address.city`, `items.0.title`.
 */
export interface FormActions {
  /** Sets one field's value, as if the user typed it (updates `dirty`, runs change validation). */
  setFieldValue(path: string, value: unknown): void
  /** Sets several values at once from a nested object, silently (no validation, errors kept). */
  setValues(values: Record<string, unknown>): void
  /**
   * Shows `message` on a field (e.g. an error from your API), before its other errors. It is
   * cleared the next time that field validates; `undefined` clears it now. A path that
   * matches no field adds the message to `formErrors` instead.
   */
  setFieldError(path: string, message: string | undefined): void
  /** `setFieldError` for several fields at once, keyed by path. */
  setErrors(errors: Record<string, string | undefined>): void
  /** Marks a field touched (its errors start showing) or untouched. */
  setFieldTouched(path: string, touched: boolean): void
  /** `setFieldTouched` for several fields at once, keyed by path. */
  setTouched(touched: Record<string, boolean>): void
  /** Resets values, touched flags, errors and submit state. See {@link ResetFormState}. */
  resetForm(state?: ResetFormState): void
  /** Validates the whole form now and returns whether it is valid. */
  validate(): Promise<boolean>
}

/**
 * Called with the form's values once a submit passes validation. Return a promise to keep
 * `isSubmitting` true until your request finishes.
 */
export type SubmitHandler = (values: Record<string, unknown>, actions: FormActions) => void | Promise<void>

/** Options accepted when starting the form engine for a schema. */
export interface FormEngineOptions extends ValidationTriggers {
  /**
   * Initial values, shaped like the schema itself (nested objects for groups, real arrays
   * for `ArrayFieldEntry`, e.g. `{ specialties: [{ title: 'js', duration: 6 }] }`), not a
   * flat dotted-path record. Fields with no corresponding entry start undefined.
   */
  initialValues?: Record<string, unknown>
}

/**
 * The runtime API returned by the engine composable. Built once per `<Form>` instance from
 * a `FormSchema`; owns the reactive {@link FormState} and every operation that reads or
 * mutates it. This is the one place EzForm calls into the user's validators. Nothing above
 * this layer (the renderer, the rendered components) ever touches a validator directly.
 */
export interface FormEngine extends FormActions {
  /** The engine's live, reactive state: per-field state, group errors, and submit flags. */
  state: FormState
  /**
   * Derives the minimal binding a rendered component needs for one field, from that
   * field's current `FieldState`. Called by the renderer once per field, every re-render.
   */
  getFieldBinding<T = unknown>(name: string): import('./field-state').FieldBinding<T>
  /**
   * The native-element alternative to `getFieldBinding`: `v-bind` straight onto an
   * `<input>`/`<textarea>`/`<select>` instead of a v-model component. Reads/writes
   * `.value` as a string; a field needing real typed values should use `getFieldBinding`
   * on a wrapping component instead.
   */
  getNativeFieldBinding(name: string): import('./field-state').NativeFieldBinding<string>
  /** Runs one field's validator(s) and updates its `errors`/`validating` state. */
  validateField(name: string): Promise<void>
  /** Runs one group's cross-field validator(s), routing issues by `path` into `fields` or `groupErrors`. */
  validateGroup(name: string): Promise<void>
  /** Runs one array's whole-value validator(s), updating `arrayErrors` for that array's path. */
  validateArray(path: string): Promise<void>
  /**
   * Instantiates a new item at the end of an array field (from its `items` template),
   * optionally seeded with `value`, registering its descendants' field/group/array state.
   * A no-op if `maxItems` is already reached.
   */
  addArrayItem(path: string, value?: unknown): void
  /**
   * Removes the item at `index` from an array field and shifts every later item's state down
   * by one index, so indices stay contiguous. A no-op if `minItems` would be violated.
   */
  removeArrayItem(path: string, index: number): void
  /**
   * Inserts a new item at `index` (optionally seeded with `value`), shifting items at or
   * after `index` up by one. `index` must be in `[0, length]`; out of range, or `maxItems`
   * already reached, is a no-op.
   */
  insertArrayItem(path: string, index: number, value?: unknown): void
  /** Sugar for `insertArrayItem(path, 0, value)`. */
  prependArrayItem(path: string, value?: unknown): void
  /**
   * Swaps two items' entire state (value, errors, touched, dirty, nested descendants). A
   * no-op if either index is out of range.
   */
  swapArrayItems(path: string, indexA: number, indexB: number): void
  /**
   * Moves the item at `fromIndex` to `toIndex`, shifting the items in between. A no-op if
   * either index is out of range.
   */
  moveArrayItem(path: string, fromIndex: number, toIndex: number): void
  /**
   * Replaces the value at `index` without reordering anything. For an object-shaped item
   * (a group), writes `value`'s fields into each descendant field; for a scalar item, sets
   * the single field's value directly. A no-op if `index` is out of range.
   */
  updateArrayItem(path: string, index: number, value: unknown): void
  /**
   * Replaces the whole array's current items with `items`, resizing (respecting
   * `minItems`/`maxItems`) and seeding each new value the same way as `updateArrayItem`.
   */
  replaceArray(path: string, items: unknown[]): void
  /** Validates every field and group in the schema; updates and returns overall `isValid`. */
  validateAll(): Promise<boolean>
  /**
   * Builds a submit handler: marks `submitAttempted`, runs `validateAll`, then calls
   * `onValid(values, actions)` if valid (awaiting it, with `isSubmitting` true meanwhile), or
   * `onInvalid` with the current state otherwise.
   */
  handleSubmit(
    onValid: SubmitHandler,
    onInvalid?: (state: FormState) => void,
  ): () => Promise<void>
  /**
   * The current value of every field, reconstructed into the same nested shape as
   * `initialValues` (real arrays for array fields, nested objects for groups), never the
   * engine's internal dotted-path keys.
   */
  values: Record<string, unknown>
  /**
   * The same nested shape as `values`, but containing only fields whose `FieldState.dirty`
   * is `true`: fields the user has actually changed from their initial value. Useful for
   * partial-update submits (e.g. a PATCH that shouldn't overwrite untouched fields).
   */
  dirtyValues: Record<string, unknown>
  /** Each field's first error, keyed by path; fields without errors are left out. */
  errors: Record<string, string>
  /** Each field's touched flag, keyed by path. */
  touched: Record<string, boolean>
  /** Each field's dirty flag, keyed by path. */
  dirty: Record<string, boolean>
}
