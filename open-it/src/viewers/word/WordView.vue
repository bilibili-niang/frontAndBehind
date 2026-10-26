<script setup lang="ts">
// Word 查看器（v1.5）：docx-preview 渲染（docx = zip + OOXML，库内自解压）
// .doc 老格式（OLE2）无轻量渲染方案，保持 hex 兜底（registry 静态路由）
import { onMounted, ref, watch } from 'vue'
import type { Tab } from '@/stores/tabs'
import { readFileBytes } from '@/services/bridge'

const props = defineProps<{ tab: Tab }>()

const container = ref<HTMLElement | null>(null)
const error = ref<string | null>(null)
const loading = ref(true)

onMounted(async () => {
  await load()
})

// sessionId 异步回填后重跑（TextView 同款竞态修复）
watch(
  () => props.tab.sessionId,
  (v, old) => {
    if (v && !old) void load()
  },
)

async function load(): Promise<void> {
  error.value = null
  try {
    if (!props.tab.sessionId) throw new Error(props.tab.error ?? '会话未建立')
    const bytes = await readFileBytes(props.tab.sessionId)
    const { renderAsync } = await import('docx-preview')
    // 默认参数渲染（inWrapper 等）——自定义参数组合曾致 section 丢失（实测 0 section 0 文字）
    await renderAsync(new Uint8Array(bytes), container.value ?? undefined)
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="word-view">
    <p v-if="loading" class="hint">渲染中…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-show="!error" ref="container" class="docx-container"></div>
  </div>
</template>

<style scoped lang="scss">
.word-view {
  height: 100%;
  overflow: auto;
  background: var(--oi-bg);
}

.hint,
.error {
  padding: var(--oi-space-4, 16px);
  color: var(--oi-fg-muted, #888);
  font-size: 13px;
}

.error {
  color: #e5484d;
}

// docx-preview 默认注入 .docx-wrapper（灰底 + 居中纸张布局）——容器只管滚动
.docx-container {
  min-height: 100%;
}
</style>
