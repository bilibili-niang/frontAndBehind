<template>
  <div class="request-header">
    <div class="request-header-main">
      <ice-select :value="method" size="small" class="request-method" @update:value="onMethodChange">
        <ice-select-option v-for="item in methods" :key="item" :value="item">{{ item }}</ice-select-option>
      </ice-select>

      <div class="request-url-group">
        <ice-input
          :value="baseUrl"
          size="small"
          class="request-base-url"
          placeholder="Base URL"
          @update:value="onBaseUrlChange"
        />
        <span class="request-url-separator">{{ path }}</span>
      </div>

      <div class="request-header-actions">
        <Button type="primary" size="small" :loading="isExecuting" @click="onSend">
          {{ isExecuting ? '请求中' : '发送' }}
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Button } from '@pkg/ui'

defineProps<{
  method: string
  baseUrl: string
  path: string
  isExecuting: boolean
}>()

const emit = defineEmits<{
  'update:method': [method: string]
  'update:baseUrl': [baseUrl: string]
  send: []
}>()

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

function onMethodChange(value: string) {
  emit('update:method', value)
}

function onBaseUrlChange(value: string) {
  emit('update:baseUrl', value)
}

function onSend() {
  emit('send')
}
</script>

<style scoped lang="scss">
.request-header {
  background: var(--ice-color-bg-200);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  padding: var(--spacing-sm);
}

.request-header-main {
  display: flex;
  align-items: center;
  gap: 8px;
}

.request-method {
  width: 90px;
  flex-shrink: 0;
}

.request-url-group {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.request-base-url {
  flex: 1;
  min-width: 0;
}

.request-url-separator {
  font-family: 'Roboto Mono', monospace;
  color: var(--color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.request-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
</style>
