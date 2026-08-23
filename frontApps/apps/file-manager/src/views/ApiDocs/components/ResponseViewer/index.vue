<template>
  <section class="response-viewer">
    <div v-if="error" class="response-error">{{ error }}</div>
    <template v-else-if="response">
      <div class="response-meta">
        <ice-tag :color="getStatusColor(response.status)">{{ response.status }} {{ response.statusText }}</ice-tag>
        <span>{{ response.durationMs }} ms</span>
        <span>{{ formatSize(response.sizeBytes) }}</span>
        <ice-tag v-if="response.truncated" color="orange">响应已截断</ice-tag>
      </div>
      <ice-tabs v-model:activeKey="activeTab">
        <ice-tab-pane key="body" tab="响应体">
          <pre class="response-body">{{ formattedBody }}</pre>
        </ice-tab-pane>
        <ice-tab-pane key="headers" tab="响应 Headers">
          <div class="response-headers">
            <div v-for="(value, key) in response.headers" :key="key" class="response-header-row">
              <strong>{{ key }}</strong>
              <span>{{ value }}</span>
            </div>
          </div>
        </ice-tab-pane>
      </ice-tabs>
      <Button size="small" @click="copyResponse">复制响应</Button>
    </template>
    <div v-else class="response-empty">选择接口并发送请求后，响应会显示在这里</div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, message } from '@pkg/ui'
import type { ApiDebugResponse } from '@/api/types/apiDebug'

const props = defineProps<{ response: ApiDebugResponse | null; error: string }>()
const activeTab = ref('body')
const formattedBody = computed(() => {
  if (!props.response) return ''
  try { return JSON.stringify(JSON.parse(props.response.body), null, 2) } catch { return props.response.body }
})
function getStatusColor(status: number) {
  if (status >= 200 && status < 300) return 'green'
  if (status >= 400 && status < 500) return 'orange'
  if (status >= 500) return 'red'
  return 'default'
}
function formatSize(size: number) {
  return size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`
}
async function copyResponse() {
  if (!props.response) return
  try {
    await navigator.clipboard.writeText(props.response.body)
    message.success('响应已复制')
  } catch { message.error('复制失败') }
}
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
