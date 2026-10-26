<script setup lang="ts">
// XMind 查看器（v1.5）：zip 解包（fflate）→ content.json → 缩进节点树
import { onMounted, ref, watch } from 'vue'
import { unzipSync } from 'fflate'
import type { Tab } from '@/stores/tabs'
import { readFileBytes } from '@/services/bridge'
import { extractContentJson, flattenXmind, parseXmindContent } from './parseXmind'

const props = defineProps<{ tab: Tab }>()

const flat = ref<{ title: string; depth: number }[]>([])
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
    const files = unzipSync(new Uint8Array(bytes))
    const jsonText = extractContentJson(files)
    const { root } = parseXmindContent(jsonText)
    flat.value = flattenXmind(root)
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="xmind-view">
    <div class="xmind-head">
      <span class="title">{{ flat[0]?.title ?? props.tab.name }}</span>
    </div>
    <p v-if="loading" class="hint">解析中…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="tree">
      <div
        v-for="(n, i) in flat"
        :key="i"
        class="node"
        :style="{ paddingLeft: `${n.depth * 24 + 12}px` }"
        :class="{ root: n.depth === 0 }"
      >
        {{ n.title }}
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.xmind-view {
  height: 100%;
  overflow: auto;
  padding: var(--oi-space-4, 16px);
}

.xmind-head {
  margin-bottom: var(--oi-space-3, 12px);
}

.title {
  font-size: 16px;
  font-weight: 600;
  color: var(--oi-accent);
}

.hint,
.error {
  color: var(--oi-fg-muted, #888);
  font-size: 13px;
}

.error {
  color: #e5484d;
}

.node {
  padding: 4px 12px;
  border-left: 2px solid var(--oi-border);
  color: var(--oi-text);
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.root {
    border-left-color: var(--oi-accent);
    font-weight: 600;
    font-size: 14px;
  }
}
</style>
