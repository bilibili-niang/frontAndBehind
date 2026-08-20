<template>
  <a-modal
    :open="open"
    title="设置 Base URL"
    :footer="null"
    @cancel="handleCancel"
  >
    <a-form layout="vertical">
      <a-form-item label="Base URL">
        <a-input
          :value="value"
          placeholder="http://localhost:8080"
          @update:value="updateValue"
        />
      </a-form-item>
      <div v-if="hint" class="base-url-hint">
        文档中定义: {{ hint }}
      </div>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
const props = defineProps<{
  open: boolean
  value: string
  hint?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'update:value': [value: string]
}>()

function updateValue(value: string) {
  emit('update:value', value)
}

function handleCancel() {
  emit('update:open', false)
}
</script>

<style scoped lang="scss">
.base-url-hint {
  color: var(--color-text-secondary);
  font-size: 14px;
}
</style>
