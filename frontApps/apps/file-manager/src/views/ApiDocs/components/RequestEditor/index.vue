<template>
  <section class="request-editor">
    <div class="request-editor-toolbar">
      <a-select :value="method" class="request-method" @change="emit('update:method', $event)">
        <a-select-option v-for="item in methods" :key="item" :value="item">{{ item }}</a-select-option>
      </a-select>
      <a-input :value="url" class="request-url" disabled />
      <Button type="primary" :loading="isExecuting" @click="emit('execute')">
        {{ isExecuting ? '请求中' : '发送' }}
      </Button>
      <Button v-if="isExecuting" @click="emit('cancel')">取消</Button>
    </div>

    <a-tabs v-model:activeKey="activeTab" class="request-editor-tabs">
      <a-tab-pane key="params" tab="参数">
        <div class="parameter-list">
          <div v-for="parameter in parameters" :key="`${parameter.in}:${parameter.name}`" class="parameter-row">
            <span class="parameter-name">{{ parameter.name }}</span>
            <a-tag>{{ parameter.in }}</a-tag>
            <a-input
              :value="getValue(parameter)"
              :placeholder="parameter.required ? '必填' : '可选'"
              @update:value="setValue(parameter, $event)"
            />
          </div>
          <span v-if="!parameters.length" class="parameter-empty">当前接口没有可填写参数</span>
        </div>
      </a-tab-pane>
      <a-tab-pane key="headers" tab="Headers">
        <div class="key-value-list">
          <div v-for="(_, key) in props.headers" :key="key" class="key-value-row">
            <a-input :value="key" disabled />
            <a-input :value="props.headers[key]" @update:value="setMapValue(props.headers, key, $event)" />
          </div>
          <Button size="small" @click="addMapValue(props.headers)">新增 Header</Button>
        </div>
      </a-tab-pane>
      <a-tab-pane key="auth" tab="认证">
        <div class="auth-fields">
          <a-select :value="props.auth.type" @change="updateAuthType">
            <a-select-option value="none">无认证</a-select-option>
            <a-select-option value="bearer">Bearer Token</a-select-option>
            <a-select-option value="basic">Basic Auth</a-select-option>
            <a-select-option value="api-key">API Key</a-select-option>
          </a-select>
          <a-input v-if="auth.type === 'bearer'" :value="props.auth.token" placeholder="Token" @update:value="updateAuth('token', $event)" />
          <template v-if="auth.type === 'basic'">
            <a-input :value="props.auth.username" placeholder="用户名" @update:value="updateAuth('username', $event)" />
            <a-input-password :value="props.auth.password" placeholder="密码" @update:value="updateAuth('password', $event)" />
          </template>
          <template v-if="auth.type === 'api-key'">
            <a-input :value="props.auth.key" placeholder="Header 名称" @update:value="updateAuth('key', $event)" />
            <a-input :value="props.auth.value" placeholder="Header 值" @update:value="updateAuth('value', $event)" />
          </template>
        </div>
      </a-tab-pane>
      <a-tab-pane key="body" tab="Body">
        <MonacoEditor :model-value="body" language="json" @update:model-value="emit('update:body', $event)" />
      </a-tab-pane>
    </a-tabs>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Button } from '@pkg/ui'
import MonacoEditor from '@/components/MonacoEditor/index.vue'
import type { ApiDebugAuth, ApiDebugParameter } from '@/api/types/apiDebug'

const props = defineProps<{
  method: string
  url: string
  parameters: ApiDebugParameter[]
  pathParams: Record<string, string>
  query: Record<string, string>
  headers: Record<string, string>
  auth: ApiDebugAuth
  body: string
  isExecuting: boolean
}>()
const emit = defineEmits<{
  (event: 'update:method', value: string): void
  (event: 'update:url', value: string): void
  (event: 'update:body', value: string): void
  (event: 'update:pathParams', value: Record<string, string>): void
  (event: 'update:query', value: Record<string, string>): void
  (event: 'update:headers', value: Record<string, string>): void
  (event: 'update:auth', value: ApiDebugAuth): void
  (event: 'execute'): void
  (event: 'cancel'): void
}>()

const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']
const activeTab = ref('params')

function getMap(parameter: ApiDebugParameter) {
  if (parameter.in === 'path') return props.pathParams
  if (parameter.in === 'header') return props.headers
  if (parameter.in === 'cookie') return props.query
  return props.query
}
function getValue(parameter: ApiDebugParameter) { return getMap(parameter)[parameter.name] || '' }
function setValue(parameter: ApiDebugParameter, value: string) {
  const target = { ...getMap(parameter), [parameter.name]: value }
  if (parameter.in === 'path') emit('update:pathParams', target)
  else if (parameter.in === 'header') emit('update:headers', target)
  else emit('update:query', target)
}
function setMapValue(target: Record<string, string>, key: string, value: string) {
  emit('update:headers', { ...target, [key]: value })
}
function addMapValue(target: Record<string, string>) {
  const key = `header${Object.keys(target).length + 1}`
  emit('update:headers', { ...target, [key]: '' })
}
function updateAuthType(type: ApiDebugAuth['type']) { emit('update:auth', { type }) }
function updateAuth(key: keyof ApiDebugAuth, value: string) { emit('update:auth', { ...props.auth, [key]: value }) }
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
