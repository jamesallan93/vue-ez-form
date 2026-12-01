import { computed, reactive } from 'vue'
import type { StandardSchemaV1 } from '@standard-schema/spec'
import type {
    ArrayFieldEntry,
    FieldEntry,
    FieldValidator,
    FormSchema,
    GroupFieldEntry,
    InputFieldEntry,
    ValidationContext,
} from '../types/field'
import type { FieldBinding, NativeFieldBinding } from '../types/field-state'
import type { FormState } from '../types/form-state'
import type { FormActions, FormEngine, FormEngineOptions, ResetFormState, SubmitHandler } from '../types/form-engine'

interface NormalizedIssue {
    message: string
    path?: ReadonlyArray<PropertyKey>
}

async function normalizeIssues(
    validator: FieldValidator,
    value: unknown,
    getContext: () => ValidationContext,
): Promise<NormalizedIssue[]> {
    if (typeof validator === 'function') {
        const result = validator(value, getContext())
        return result === true ? [] : [{ message: result }]
    }

    const schema = validator as StandardSchemaV1
    const result = await schema['~standard'].validate(value)
    return 'issues' in result && result.issues
        ? result.issues.map((issue) => ({ message: issue.message, path: issue.path as PropertyKey[] | undefined }))
        : []
}

function toValidatorList(validate: FieldValidator | FieldValidator[] | undefined): FieldValidator[] {
    if (!validate) return []
    return Array.isArray(validate) ? validate : [validate]
}

/**
 * Runs validators in order, stopping at the first one that reports issues. `getContext` is
 * only called (once) if a function validator actually runs, so a Standard Schema-only chain
 * never pays for rebuilding the form's values.
 */
async function runValidators(
    validate: FieldValidator | FieldValidator[] | undefined,
    value: unknown,
    getContext: () => ValidationContext,
): Promise<NormalizedIssue[]> {
    let context: ValidationContext | undefined
    const lazyContext = () => (context ??= getContext())
    for (const validator of toValidatorList(validate)) {
        const issues = await normalizeIssues(validator, value, lazyContext)
        if (issues.length) return issues
    }
    return []
}

/** Joins a Standard Schema issue path (keys or `{ key }` segments) into a dotted path. */
function issuePathToString(path: ReadonlyArray<unknown> | undefined): string {
    if (!path?.length) return ''
    return path
        .map((segment) =>
            typeof segment === 'object' && segment !== null && 'key' in segment
                ? String((segment as { key: PropertyKey }).key)
                : String(segment),
        )
        .join('.')
}

/** The dotted path of the object holding `path` (`''` for a top-level entry). */
function parentPathOf(path: string): string {
    const index = path.lastIndexOf('.')
    return index === -1 ? '' : path.slice(0, index)
}

/** True when one path is the other, or an ancestor/descendant of it (`''` is the root). */
function pathsOverlap(a: string, b: string): boolean {
    if (a === '' || b === '') return true
    return a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`)
}

/**
 * Wraps `source` so every property read records its dotted path into `reads`, recursively.
 * This is how the engine learns, with no config, which values a function validator depends
 * on (e.g. `values.password`), so it can re-run that validator when one of them changes.
 */
function trackReads(source: unknown, basePath: string, reads: Set<string>): unknown {
    if (source === null || typeof source !== 'object') return source
    return new Proxy(source as object, {
        get(target, key, receiver) {
            const value = Reflect.get(target, key, receiver)
            if (typeof key !== 'string') return value
            const path = basePath ? `${basePath}.${key}` : key
            reads.add(path)
            return trackReads(value, path, reads)
        },
        has(target, key) {
            if (typeof key === 'string') reads.add(basePath ? `${basePath}.${key}` : key)
            return Reflect.has(target, key)
        },
        ownKeys(target) {
            // Enumerating (Object.keys, spreading) depends on every key, so on the whole object.
            reads.add(basePath)
            return Reflect.ownKeys(target)
        },
    })
}

/** Rewrites a `kind:path` validation-target key from under `oldPrefix` to `newPrefix`. */
function rewriteTargetKey(key: string, oldPrefix: string, newPrefix: string): string | null {
    const separator = key.indexOf(':')
    const rewritten = rewritePath(key.slice(separator + 1), oldPrefix, newPrefix)
    return rewritten === null ? null : `${key.slice(0, separator)}:${rewritten}`
}

/** True when a `kind:path` validation-target key's path falls under `prefix`. */
function targetIsUnder(key: string, prefix: string): boolean {
    return isUnderPath(key.slice(key.indexOf(':') + 1), prefix)
}

function joinPath(prefix: string, key: string): string {
    return prefix ? `${prefix}.${key}` : key
}

/** Reads a value out of a nested object/array by a dotted path (numeric segments index arrays). */
function getAtPath(source: unknown, path: string): unknown {
    let current: unknown = source
    for (const segment of path.split('.')) {
        if (current == null) return undefined
        current = (current as Record<string, unknown>)[segment]
    }
    return current
}

/** Writes a value into a nested object/array by a dotted path, creating arrays for numeric segments. */
function setAtPath(target: Record<string, unknown>, path: string, value: unknown): void {
    const segments = path.split('.')
    let current: Record<string, unknown> = target
    for (let i = 0; i < segments.length - 1; i++) {
        const segment = segments[i]!
        const nextIsIndex = /^\d+$/.test(segments[i + 1]!)
        if (current[segment] === undefined) {
            current[segment] = nextIsIndex ? [] : {}
        }
        current = current[segment] as Record<string, unknown>
    }
    current[segments[segments.length - 1]!] = value
}

/** True when `path` is exactly `prefix`, or a descendant of it (`prefix.` + anything). */
function isUnderPath(path: string, prefix: string): boolean {
    return path === prefix || path.startsWith(`${prefix}.`)
}

/** Rewrites `path` from under `oldPrefix` to under `newPrefix`; returns null if unaffected. */
function rewritePath(path: string, oldPrefix: string, newPrefix: string): string | null {
    if (path === oldPrefix) return newPrefix
    if (path.startsWith(`${oldPrefix}.`)) return newPrefix + path.slice(oldPrefix.length)
    return null
}

export function useFormEngine(schema: FormSchema, options: FormEngineOptions = {}): FormEngine {
    const initialValues = options.initialValues ?? {}
    /** What `dirty` compares against: the initial values, or the values of the last `resetForm({ values })`. */
    let baselineValues: Record<string, unknown> = initialValues

    const fieldEntries = new Map<string, InputFieldEntry>()
    const groupEntries = new Map<string, GroupFieldEntry>()
    const arrayEntries = new Map<string, ArrayFieldEntry>()

    // Validation bookkeeping, deliberately non-reactive. Keys of the form `kind:path`
    // (`field:email`, `group:address`, `array:items`, `form:`) name a validation target.
    /** Each field's errors from its own `validate`, kept apart from cross-field errors. */
    const ownErrors = new Map<string, string[]>()
    /** Errors a group or the form attributed to a field: field path → target key → messages. */
    const crossErrors = new Map<string, Map<string, string[]>>()
    /** The value paths each target's function validators read through their context on their last run. */
    const dependencies = new Map<string, Set<string>>()
    /** Latest run number per target, so a slow stale async run never overwrites a newer result. */
    const runTokens = new Map<string, number>()
    /** Errors set from code (`setFieldError`), shown first and cleared on the field's next validation. */
    const manualErrors = new Map<string, string>()

    const state = reactive<FormState>({
        fields: {},
        groupErrors: {},
        formErrors: [],
        arrayLengths: {},
        arrayErrors: {},
        submitAttempted: false,
        isSubmitting: false,
        isValid: true,
    })

    /**
     * Registers `entry` under `path`, seeding its value from `initialValue` if provided,
     * else `defaultValue` (the same slice of `schema.defaultValues`), else, for a leaf
     * input field, that field's own `defaultValue`. See the field-schema spec's "Default
     * values" requirement for the full precedence chain.
     */
    function registerEntry(path: string, entry: FieldEntry, initialValue: unknown, defaultValue: unknown) {
        if ('fields' in entry) {
            groupEntries.set(path, entry)
            state.groupErrors[path] = []
            for (const [childKey, child] of Object.entries(entry.fields)) {
                registerEntry(
                    joinPath(path, childKey),
                    child,
                    getAtPath(initialValue, childKey),
                    getAtPath(defaultValue, childKey),
                )
            }
            return
        }
        if ('items' in entry) {
            arrayEntries.set(path, entry)
            state.arrayLengths[path] = 0
            state.arrayErrors[path] = []
            const seedArray = Array.isArray(initialValue) ? initialValue : Array.isArray(defaultValue) ? defaultValue : undefined
            const seedLength = seedArray ? seedArray.length : (entry.minItems ?? 0)
            for (let i = 0; i < seedLength; i++) {
                instantiateArrayItem(
                    path,
                    entry,
                    i,
                    Array.isArray(initialValue) ? initialValue[i] : undefined,
                    Array.isArray(defaultValue) ? defaultValue[i] : undefined,
                )
            }
            state.arrayLengths[path] = seedLength
            return
        }
        if (!('name' in entry)) return // static: no state

        fieldEntries.set(path, entry)
        state.fields[path] = {
            value: initialValue !== undefined ? initialValue : defaultValue !== undefined ? defaultValue : entry.defaultValue,
            errors: [],
            touched: false,
            dirty: false,
            validating: false,
        }
    }

    function instantiateArrayItem(
        arrayPath: string,
        entry: ArrayFieldEntry,
        index: number,
        initialValue: unknown,
        defaultValue: unknown,
    ) {
        registerEntry(joinPath(arrayPath, String(index)), entry.items, initialValue, defaultValue)
    }

    /**
     * Resolves one field's seed value for `resetForm`: `source` (`nextValues` or
     * `initialValues`) → `schema.defaultValues` → the field's own `defaultValue` →
     * `undefined`. Same precedence chain as `registerEntry`'s initial seeding.
     */
    function resolveFieldSeed(path: string, source: unknown): unknown {
        const fromSource = getAtPath(source, path)
        if (fromSource !== undefined) return fromSource
        const fromSchemaDefaults = getAtPath(schema.defaultValues, path)
        if (fromSchemaDefaults !== undefined) return fromSchemaDefaults
        return fieldEntries.get(path)?.defaultValue
    }

    /** Writes a field's visible `errors`: its own errors first, then any cross-field ones. */
    function syncFieldErrors(path: string) {
        const field = state.fields[path]
        if (!field) return
        const cross = crossErrors.get(path)
        const manual = manualErrors.get(path)
        field.errors = [
            ...(manual !== undefined ? [manual] : []),
            ...(ownErrors.get(path) ?? []),
            ...(cross ? [...cross.values()].flat() : []),
        ]
    }

    /**
     * Moves (or, with `newPrefix` null, drops) every piece of validation bookkeeping under
     * `oldPrefix`, alongside the field state `moveSubtree`/`deregisterUnder` move. Pending
     * runs for those targets lose their token, so their late results are discarded.
     */
    function remapValidation(oldPrefix: string, newPrefix: string | null) {
        const movedOwn: [string, string[]][] = []
        for (const [path, errors] of [...ownErrors]) {
            if (!isUnderPath(path, oldPrefix)) continue
            ownErrors.delete(path)
            if (newPrefix !== null) movedOwn.push([rewritePath(path, oldPrefix, newPrefix)!, errors])
        }
        for (const [path, errors] of movedOwn) ownErrors.set(path, errors)

        const movedManual: [string, string][] = []
        for (const [path, message] of [...manualErrors]) {
            if (!isUnderPath(path, oldPrefix)) continue
            manualErrors.delete(path)
            if (newPrefix !== null) movedManual.push([rewritePath(path, oldPrefix, newPrefix)!, message])
        }
        for (const [path, message] of movedManual) manualErrors.set(path, message)

        const movedCross: [string, Map<string, string[]>][] = []
        for (const [path, sources] of [...crossErrors]) {
            const rekeyed = new Map<string, string[]>()
            for (const [source, messages] of sources) {
                if (!targetIsUnder(source, oldPrefix)) rekeyed.set(source, messages)
                else if (newPrefix !== null) rekeyed.set(rewriteTargetKey(source, oldPrefix, newPrefix)!, messages)
            }
            if (isUnderPath(path, oldPrefix)) {
                crossErrors.delete(path)
                if (newPrefix !== null) movedCross.push([rewritePath(path, oldPrefix, newPrefix)!, rekeyed])
            } else {
                crossErrors.set(path, rekeyed)
            }
        }
        for (const [path, sources] of movedCross) crossErrors.set(path, sources)
        // A dropped group/form source may have been feeding errors to a field that stays.
        if (newPrefix === null) for (const path of crossErrors.keys()) syncFieldErrors(path)

        const movedDependencies: [string, Set<string>][] = []
        for (const [key, reads] of [...dependencies]) {
            const rewrittenReads = new Set(
                [...reads].map((read) => (newPrefix === null ? read : (rewritePath(read, oldPrefix, newPrefix) ?? read))),
            )
            if (targetIsUnder(key, oldPrefix)) {
                dependencies.delete(key)
                if (newPrefix !== null) movedDependencies.push([rewriteTargetKey(key, oldPrefix, newPrefix)!, rewrittenReads])
            } else {
                dependencies.set(key, rewrittenReads)
            }
        }
        for (const [key, reads] of movedDependencies) dependencies.set(key, reads)

        for (const key of [...runTokens.keys()]) {
            if (targetIsUnder(key, oldPrefix)) runTokens.delete(key)
        }
    }

    /** Walks every registered entry whose path falls under `prefix` and discards its state. */
    function deregisterUnder(prefix: string) {
        remapValidation(prefix, null)
        for (const key of [...fieldEntries.keys()]) {
            if (isUnderPath(key, prefix)) {
                fieldEntries.delete(key)
                delete state.fields[key]
            }
        }
        for (const key of [...groupEntries.keys()]) {
            if (isUnderPath(key, prefix)) {
                groupEntries.delete(key)
                delete state.groupErrors[key]
            }
        }
        for (const key of [...arrayEntries.keys()]) {
            if (isUnderPath(key, prefix)) {
                arrayEntries.delete(key)
                delete state.arrayLengths[key]
                delete state.arrayErrors[key]
            }
        }
    }

    /** Moves every registered entry whose path falls under `oldPrefix` to the same path under `newPrefix`. */
    function moveSubtree(oldPrefix: string, newPrefix: string) {
        remapValidation(oldPrefix, newPrefix)
        for (const key of [...fieldEntries.keys()]) {
            const newKey = rewritePath(key, oldPrefix, newPrefix)
            if (!newKey) continue
            fieldEntries.set(newKey, fieldEntries.get(key)!)
            fieldEntries.delete(key)
            state.fields[newKey] = state.fields[key]!
            delete state.fields[key]
        }
        for (const key of [...groupEntries.keys()]) {
            const newKey = rewritePath(key, oldPrefix, newPrefix)
            if (!newKey) continue
            groupEntries.set(newKey, groupEntries.get(key)!)
            groupEntries.delete(key)
            state.groupErrors[newKey] = state.groupErrors[key]!
            delete state.groupErrors[key]
        }
        for (const key of [...arrayEntries.keys()]) {
            const newKey = rewritePath(key, oldPrefix, newPrefix)
            if (!newKey) continue
            arrayEntries.set(newKey, arrayEntries.get(key)!)
            arrayEntries.delete(key)
            state.arrayLengths[newKey] = state.arrayLengths[key]!
            state.arrayErrors[newKey] = state.arrayErrors[key]!
            delete state.arrayLengths[key]
            delete state.arrayErrors[key]
        }
    }

    for (const [key, entry] of Object.entries(schema.fields)) {
        registerEntry(key, entry, getAtPath(initialValues, key), getAtPath(schema.defaultValues, key))
    }

    function addArrayItem(path: string, value?: unknown): void {
        const entry = arrayEntries.get(path)
        if (!entry) return
        const length = state.arrayLengths[path] ?? 0
        if (entry.maxItems !== undefined && length >= entry.maxItems) return
        instantiateArrayItem(path, entry, length, value, undefined)
        state.arrayLengths[path] = length + 1
    }

    function removeArrayItem(path: string, index: number): void {
        const entry = arrayEntries.get(path)
        if (!entry) return
        const length = state.arrayLengths[path] ?? 0
        if (index < 0 || index >= length) return
        if (entry.minItems !== undefined && length <= entry.minItems) return

        deregisterUnder(joinPath(path, String(index)))
        for (let i = index + 1; i < length; i++) {
            moveSubtree(joinPath(path, String(i)), joinPath(path, String(i - 1)))
        }
        state.arrayLengths[path] = length - 1
    }

    /** Inserts a new item at `index`, shifting items at/after it up by one. A no-op when
     * `index` is out of `[0, length]` or `maxItems` is already reached. */
    function insertArrayItem(path: string, index: number, value?: unknown): void {
        const entry = arrayEntries.get(path)
        if (!entry) return
        const length = state.arrayLengths[path] ?? 0
        if (index < 0 || index > length) return
        if (entry.maxItems !== undefined && length >= entry.maxItems) return

        // Shift descending so each item's old slot is vacated before the next one moves into it.
        for (let i = length - 1; i >= index; i--) {
            moveSubtree(joinPath(path, String(i)), joinPath(path, String(i + 1)))
        }
        instantiateArrayItem(path, entry, index, value, undefined)
        state.arrayLengths[path] = length + 1
    }

    function prependArrayItem(path: string, value?: unknown): void {
        insertArrayItem(path, 0, value)
    }

    /** Swaps two items' entire state (value, errors, touched, dirty, nested descendants). */
    function swapArrayItems(path: string, indexA: number, indexB: number): void {
        const length = state.arrayLengths[path] ?? 0
        if (indexA < 0 || indexA >= length || indexB < 0 || indexB >= length || indexA === indexB) return

        const tempPath = joinPath(path, '__ezform_swap_temp__')
        moveSubtree(joinPath(path, String(indexA)), tempPath)
        moveSubtree(joinPath(path, String(indexB)), joinPath(path, String(indexA)))
        moveSubtree(tempPath, joinPath(path, String(indexB)))
    }

    /** Moves the item at `fromIndex` to `toIndex`, shifting the items in between. */
    function moveArrayItem(path: string, fromIndex: number, toIndex: number): void {
        const length = state.arrayLengths[path] ?? 0
        if (fromIndex < 0 || fromIndex >= length || toIndex < 0 || toIndex >= length || fromIndex === toIndex) return

        const tempPath = joinPath(path, '__ezform_move_temp__')
        moveSubtree(joinPath(path, String(fromIndex)), tempPath)
        if (fromIndex < toIndex) {
            for (let i = fromIndex; i < toIndex; i++) {
                moveSubtree(joinPath(path, String(i + 1)), joinPath(path, String(i)))
            }
        } else {
            for (let i = fromIndex; i > toIndex; i--) {
                moveSubtree(joinPath(path, String(i - 1)), joinPath(path, String(i)))
            }
        }
        moveSubtree(tempPath, joinPath(path, String(toIndex)))
    }

    /**
     * Writes `value` into every registered field under `path`: directly, if `path` is itself
     * a leaf input field, or into each of its descendant fields (object-shaped item) otherwise,
     * reading each one's own slice via its relative suffix.
     */
    function setValueAtPath(path: string, value: unknown): void {
        const field = state.fields[path]
        if (field) {
            field.value = value
            return
        }
        for (const key of fieldEntries.keys()) {
            if (key === path || !isUnderPath(key, path)) continue
            const suffix = key.slice(path.length + 1)
            const descendant = state.fields[key]
            if (descendant) descendant.value = getAtPath(value, suffix)
        }
    }

    /** Replaces the value at `index` without reordering anything. A no-op if out of range. */
    function updateArrayItem(path: string, index: number, value: unknown): void {
        const length = state.arrayLengths[path] ?? 0
        if (index < 0 || index >= length) return
        setValueAtPath(joinPath(path, String(index)), value)
    }

    /** Replaces the whole array's items with `items`, resizing (respecting minItems/maxItems). */
    function replaceArray(path: string, items: unknown[]): void {
        const entry = arrayEntries.get(path)
        if (!entry) return

        const targetLength = items.length
        while ((state.arrayLengths[path] ?? 0) > targetLength) {
            const before = state.arrayLengths[path] ?? 0
            removeArrayItem(path, before - 1)
            if ((state.arrayLengths[path] ?? 0) === before) break // minItems is blocking further removal
        }
        while ((state.arrayLengths[path] ?? 0) < targetLength) {
            const before = state.arrayLengths[path] ?? 0
            addArrayItem(path)
            if ((state.arrayLengths[path] ?? 0) === before) break // maxItems is blocking further addition
        }

        const length = state.arrayLengths[path] ?? 0
        for (let i = 0; i < length && i < items.length; i++) {
            updateArrayItem(path, i, items[i])
        }
    }

    /** Starts a new run for `key`; the returned check says whether it is still the latest. */
    function beginRun(key: string): () => boolean {
        const token = (runTokens.get(key) ?? 0) + 1
        runTokens.set(key, token)
        return () => runTokens.get(key) === token
    }

    /**
     * Builds the context a function validator receives for the entry at `path`, wrapping
     * `values` and `parent` so every value the validator reads is recorded into `reads`.
     */
    function buildContext(path: string, reads: Set<string>): ValidationContext {
        const values = buildValues(false)
        const parentPath = parentPathOf(path)
        const parent = parentPath ? getAtPath(values, parentPath) : values
        return {
            values: trackReads(values, '', reads) as Record<string, unknown>,
            parent: trackReads(parent, parentPath, reads),
            path,
        }
    }

    /** Remembers what a target's function validators read on this run (or forgets it). */
    function recordDependencies(key: string, reads: Set<string>) {
        if (reads.size) dependencies.set(key, reads)
        else dependencies.delete(key)
    }

    /**
     * Splits issues reported against the entry at `basePath`: those whose full path names a
     * field become that field's cross-field errors, the rest come back as plain messages.
     */
    function routeIssues(basePath: string, issues: NormalizedIssue[]) {
        const routed = new Map<string, string[]>()
        const unrouted: string[] = []
        for (const issue of issues) {
            const relative = issuePathToString(issue.path)
            const fieldPath = relative ? joinPath(basePath, relative) : ''
            if (fieldPath && state.fields[fieldPath]) {
                routed.set(fieldPath, [...(routed.get(fieldPath) ?? []), issue.message])
            } else {
                unrouted.push(issue.message)
            }
        }
        return { routed, unrouted }
    }

    /** Replaces every cross-field error `source` previously gave any field with `routed`. */
    function applyCrossErrors(source: string, routed: Map<string, string[]>) {
        const affected = new Set<string>(routed.keys())
        for (const [path, sources] of crossErrors) {
            if (sources.delete(source)) affected.add(path)
        }
        for (const [path, messages] of routed) {
            let sources = crossErrors.get(path)
            if (!sources) crossErrors.set(path, (sources = new Map()))
            sources.set(source, messages)
        }
        for (const path of affected) {
            if (crossErrors.get(path)?.size === 0) crossErrors.delete(path)
            syncFieldErrors(path)
        }
    }

    async function validateField(name: string): Promise<void> {
        const entry = fieldEntries.get(name)
        const field = state.fields[name]
        if (!entry || !field) return

        const key = `field:${name}`
        const isLatest = beginRun(key)
        const reads = new Set<string>()
        field.validating = true
        const issues = await runValidators(entry.validate, field.value, () => buildContext(name, reads))
        if (!isLatest()) return
        recordDependencies(key, reads)
        ownErrors.set(name, issues.map((issue) => issue.message))
        manualErrors.delete(name)
        syncFieldErrors(name)
        field.validating = false
    }

    /** Runs only a group's own cross-field validator (children untouched). */
    async function runGroupValidator(name: string): Promise<void> {
        const entry = groupEntries.get(name)
        if (!entry) return

        const key = `group:${name}`
        const isLatest = beginRun(key)
        const reads = new Set<string>()
        // Reconstructed from the full values tree (not just direct field children) so a
        // nested group or array child carries its real value into the cross-field check.
        const values = (getAtPath(buildValues(false), name) ?? {}) as Record<string, unknown>
        const issues = await runValidators(entry.validate, values, () => buildContext(name, reads))
        if (!isLatest()) return
        recordDependencies(key, reads)
        const { routed, unrouted } = routeIssues(name, issues)
        applyCrossErrors(key, routed)
        state.groupErrors[name] = unrouted
    }

    async function validateGroup(name: string): Promise<void> {
        const entry = groupEntries.get(name)
        if (!entry) return

        // Refresh each direct child's own validation first, so calling validateGroup alone
        // also leaves every child's own errors current. A child that is itself a group or
        // array is refreshed the same way, recursively.
        for (const childKey of Object.keys(entry.fields)) {
            const childPath = joinPath(name, childKey)
            if (state.fields[childPath]) await validateField(childPath)
            if (groupEntries.has(childPath)) await validateGroup(childPath)
            if (arrayEntries.has(childPath)) await validateArray(childPath)
        }
        await runGroupValidator(name)
    }

    /** Runs only an array's whole-value validator (items untouched). */
    async function runArrayValidator(path: string): Promise<void> {
        const entry = arrayEntries.get(path)
        if (!entry) return

        const key = `array:${path}`
        const isLatest = beginRun(key)
        const reads = new Set<string>()
        const value = getAtPath(buildValues(false), path)
        const issues = await runValidators(entry.validate, value, () => buildContext(path, reads))
        if (!isLatest()) return
        recordDependencies(key, reads)
        state.arrayErrors[path] = issues.map((issue) => issue.message)
    }

    async function validateArray(path: string): Promise<void> {
        if (!arrayEntries.has(path)) return

        const length = state.arrayLengths[path] ?? 0
        // Refresh every item's own validation first, same reasoning as validateGroup.
        for (let i = 0; i < length; i++) {
            const itemPath = joinPath(path, String(i))
            if (state.fields[itemPath]) await validateField(itemPath)
            if (groupEntries.has(itemPath)) await validateGroup(itemPath)
            if (arrayEntries.has(itemPath)) await validateArray(itemPath)
        }
        await runArrayValidator(path)
    }

    /** Runs `FormSchema.validate` against the whole form, routing issues by path. */
    async function runFormValidator(): Promise<void> {
        if (!schema.validate) return

        const key = 'form:'
        const isLatest = beginRun(key)
        const reads = new Set<string>()
        const issues = await runValidators(schema.validate, buildValues(false), () => buildContext('', reads))
        if (!isLatest()) return
        recordDependencies(key, reads)
        const { routed, unrouted } = routeIssues('', issues)
        applyCrossErrors(key, routed)
        state.formErrors = unrouted
    }

    async function validateAll(): Promise<boolean> {
        for (const name of fieldEntries.keys()) {
            await validateField(name)
        }
        for (const name of groupEntries.keys()) {
            await runGroupValidator(name)
        }
        for (const name of arrayEntries.keys()) {
            await runArrayValidator(name)
        }
        await runFormValidator()

        state.isValid =
            Object.values(state.fields).every((field) => field.errors.length === 0) &&
            Object.values(state.groupErrors).every((errors) => errors.length === 0) &&
            Object.values(state.arrayErrors).every((errors) => errors.length === 0) &&
            state.formErrors.length === 0
        return state.isValid
    }

    /** True once the user has interacted with anything under `prefix` (`''` = the whole form). */
    function hasInteractionUnder(prefix: string): boolean {
        if (state.submitAttempted) return true
        return Object.entries(state.fields).some(([path, field]) => field.touched && (prefix === '' || isUnderPath(path, prefix)))
    }

    /** Runs one validation target by key, if the user has interacted enough for it to show. */
    function runTargetIfActive(key: string): Promise<void> | undefined {
        const separator = key.indexOf(':')
        const kind = key.slice(0, separator)
        const path = key.slice(separator + 1)
        if (kind === 'field') {
            const field = state.fields[path]
            return field && (field.touched || state.submitAttempted) ? validateField(path) : undefined
        }
        if (!hasInteractionUnder(path)) return undefined
        if (kind === 'group') return runGroupValidator(path)
        if (kind === 'array') return runArrayValidator(path)
        if (kind === 'form') return runFormValidator()
        return undefined
    }

    /**
     * Live validation after the field at `path` changed or blurred: the field itself, every
     * target whose function validators read that value, its ancestor groups and arrays, and
     * the form-level validator. Each runs only once it is relevant to show (touched / submit).
     */
    async function revalidateAfterChange(path: string): Promise<void> {
        const targets = new Set<string>([`field:${path}`])
        for (const [key, reads] of dependencies) {
            if ([...reads].some((read) => pathsOverlap(read, path))) targets.add(key)
        }
        for (let ancestor = parentPathOf(path); ancestor; ancestor = parentPathOf(ancestor)) {
            if (groupEntries.has(ancestor)) targets.add(`group:${ancestor}`)
            if (arrayEntries.has(ancestor)) targets.add(`array:${ancestor}`)
        }
        if (schema.validate) targets.add('form:')
        await Promise.all([...targets].map(runTargetIfActive))
    }

    /** Resolves a field's trigger: field entry, then form option (already merged with the app config), then `true`. */
    function triggerEnabled(name: string, trigger: 'validateOnBlur' | 'validateOnChange'): boolean {
        return fieldEntries.get(name)?.[trigger] ?? options[trigger] ?? true
    }

    /** A field's value changed (typed, or set from code): update dirty, then validate if enabled. */
    function handleValueChange(name: string, value: unknown) {
        const field = state.fields[name]
        if (!field) return
        field.value = value
        field.dirty = value !== resolveFieldSeed(name, baselineValues)
        if (triggerEnabled(name, 'validateOnChange')) void revalidateAfterChange(name)
    }

    /** A field lost focus: it is touched from now on, then validate if enabled. */
    function handleBlur(name: string) {
        const field = state.fields[name]
        if (!field) return
        field.touched = true
        if (triggerEnabled(name, 'validateOnBlur')) void revalidateAfterChange(name)
    }

    function getFieldBinding<T = unknown>(name: string): FieldBinding<T> {
        const field = state.fields[name]
        if (!field) {
            throw new Error(`EzForm: no field registered under "${name}", check the schema's field keys.`)
        }
        return {
            modelValue: field.value as T,
            error: field.touched || state.submitAttempted ? field.errors[0] : undefined,
            'onUpdate:modelValue': (value: T) => handleValueChange(name, value),
            onBlur: () => handleBlur(name),
        }
    }

    /**
     * The native-element alternative to `getFieldBinding`: `v-bind` this straight onto an
     * `<input>`/`<textarea>`/`<select>` instead of a v-model component. Reads/writes
     * `.value` as a string, same as the DOM itself does; a field needing real typed values
     * (a checkbox, a number) should use `getFieldBinding` on a wrapping component instead.
     */
    function getNativeFieldBinding(name: string): NativeFieldBinding<string> {
        const field = state.fields[name]
        if (!field) {
            throw new Error(`EzForm: no field registered under "${name}", check the schema's field keys.`)
        }
        return {
            value: field.value as string,
            name,
            onInput: (event: Event) => handleValueChange(name, (event.target as HTMLInputElement).value),
            onBlur: () => handleBlur(name),
        }
    }

    function handleSubmit(onValid: SubmitHandler, onInvalid?: (state: FormState) => void) {
        return async () => {
            state.submitAttempted = true
            state.isSubmitting = true
            try {
                const valid = await validateAll()
                if (valid) {
                    await onValid(values.value, actions)
                } else {
                    onInvalid?.(state)
                }
            } finally {
                state.isSubmitting = false
            }
        }
    }

    function resetForm(nextState: ResetFormState = {}) {
        // New values become the baseline for later resets and for `dirty`, like fresh initial values.
        if (nextState.values) baselineValues = nextState.values
        const source = baselineValues

        // Resize every array back to match the target source's length before resetting
        // field values, so add/remove calls made since setup don't leave stale extra (or
        // missing) rows behind.
        for (const path of [...arrayEntries.keys()]) {
            const entry = arrayEntries.get(path)
            if (!entry) continue
            const targetValue = getAtPath(source, path) ?? getAtPath(schema.defaultValues, path)
            const targetLength = Array.isArray(targetValue) ? targetValue.length : (entry.minItems ?? 0)
            while ((state.arrayLengths[path] ?? 0) > targetLength) {
                const before = state.arrayLengths[path] ?? 0
                removeArrayItem(path, before - 1)
                if ((state.arrayLengths[path] ?? 0) === before) break // minItems is blocking further removal
            }
            while ((state.arrayLengths[path] ?? 0) < targetLength) {
                const before = state.arrayLengths[path] ?? 0
                addArrayItem(path)
                if ((state.arrayLengths[path] ?? 0) === before) break // maxItems is blocking further addition
            }
        }

        for (const name of fieldEntries.keys()) {
            const field = state.fields[name]
            if (!field) continue
            field.value = resolveFieldSeed(name, source)
            field.errors = []
            field.touched = false
            field.dirty = false
            field.validating = false
        }
        for (const name of groupEntries.keys()) {
            state.groupErrors[name] = []
        }
        state.formErrors = []
        ownErrors.clear()
        manualErrors.clear()
        crossErrors.clear()
        // Dropping the tokens turns any validation still in flight into a discarded stale run.
        runTokens.clear()
        for (const name of arrayEntries.keys()) {
            state.arrayErrors[name] = []
        }
        state.submitAttempted = false
        state.isSubmitting = false
        state.isValid = true

        if (nextState.touched) setTouched(nextState.touched)
        if (nextState.errors) setErrors(nextState.errors)
    }

    function setFieldValue(path: string, value: unknown) {
        handleValueChange(path, value)
    }

    function setFieldError(path: string, message: string | undefined) {
        if (!state.fields[path]) {
            if (message !== undefined) state.formErrors = [...state.formErrors, message]
            return
        }
        if (message === undefined) manualErrors.delete(path)
        else manualErrors.set(path, message)
        syncFieldErrors(path)
    }

    function setErrors(errors: Record<string, string | undefined>) {
        for (const [path, message] of Object.entries(errors)) setFieldError(path, message)
    }

    function setFieldTouched(path: string, touched: boolean) {
        const field = state.fields[path]
        if (field) field.touched = touched
    }

    function setTouched(touched: Record<string, boolean>) {
        for (const [path, value] of Object.entries(touched)) setFieldTouched(path, value)
    }

    function setValues(nextValues: Record<string, unknown>) {
        for (const name of fieldEntries.keys()) {
            const field = state.fields[name]
            if (!field) continue
            const value = getAtPath(nextValues, name)
            if (value === undefined) continue
            field.value = value
            field.dirty = value !== resolveFieldSeed(name, baselineValues)
        }
    }

    /** Reconstructs a nested values object from the flat/path-keyed field state. */
    function buildValues(dirtyOnly: boolean): Record<string, unknown> {
        const result: Record<string, unknown> = {}
        for (const [path, field] of Object.entries(state.fields)) {
            if (dirtyOnly && !field.dirty) continue
            setAtPath(result, path, field.value)
        }
        return result
    }

    const values = computed<Record<string, unknown>>(() => buildValues(false))
    const dirtyValues = computed<Record<string, unknown>>(() => buildValues(true))

    /** Builds a path-keyed record from each field's state, skipping `undefined` results. */
    function flatView<T>(pick: (field: FormState['fields'][string]) => T | undefined): Record<string, T> {
        const result: Record<string, T> = {}
        for (const [path, field] of Object.entries(state.fields)) {
            const value = pick(field)
            if (value !== undefined) result[path] = value
        }
        return result
    }
    const errors = computed(() => flatView((field) => field.errors[0]))
    const touched = computed(() => flatView((field) => field.touched))
    const dirty = computed(() => flatView((field) => field.dirty))

    const actions: FormActions = {
        setFieldValue,
        setValues,
        setFieldError,
        setErrors,
        setFieldTouched,
        setTouched,
        resetForm,
        validate: validateAll,
    }

    return {
        state,
        getFieldBinding,
        getNativeFieldBinding,
        validateField,
        validateGroup,
        validateArray,
        addArrayItem,
        removeArrayItem,
        insertArrayItem,
        prependArrayItem,
        swapArrayItems,
        moveArrayItem,
        updateArrayItem,
        replaceArray,
        validateAll,
        handleSubmit,
        ...actions,
        get values() {
            return values.value
        },
        get dirtyValues() {
            return dirtyValues.value
        },
        get errors() {
            return errors.value
        },
        get touched() {
            return touched.value
        },
        get dirty() {
            return dirty.value
        },
    }
}
