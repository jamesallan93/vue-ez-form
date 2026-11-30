<script setup lang="ts">
defineProps<{
  id: string
  name: string
  label?: string
  description?: string
  required?: boolean
  error?: string
  placeholder?: string
  columns?: number
}>()

defineEmits<{
  blur: []
}>()

const modelValue = defineModel<string>()
</script>

<template>
  <div>
    <label v-if="label" :for="id">
      {{ label }}
      <span v-if="required">*</span>
    </label>
    <input
      :id="id"
      :name="name"
      v-model="modelValue"
      :placeholder="placeholder"
      :aria-invalid="!!error"
      @blur="$emit('blur')"
    />
    <p v-if="description">{{ description }}</p>
    <p v-if="error">{{ error }}</p>
  </div>
</template>
