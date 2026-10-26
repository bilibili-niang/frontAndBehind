<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Tab } from '@/stores/tabs'
import { readLines } from '@/services/bridge'
import { useSettingsStore } from '@/stores/settings'
import { getMarkdownRenderer } from './renderer'

const props = defineProps<{ tab: Tab }>()
const settings = useSettingsStore()

const html = ref('')
const error = ref<string | null>(null)

const renderer = computed(() => getMarkdownRenderer(settings.markdownParser))

async function render(): Promise<void> {
  if (!props.tab.sessionId) {
    error.value = props.tab.error ?? '会话未建立'
    return
  }
  try {
    // MD 文档体量有限：全量行拼接后渲染（大文件场景 MD 不是目标格式）
    const all = await readLines(props.tab.sessionId, 0, 10_000_000)
    const md = all.map((l) => l.text).join('\n')
    html.value = renderer.value.render(md)
    error.value = null
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

onMounted(() => void render())
watch(renderer, () => void render()) // 设置页即选即效（ADR-006）
watch(
  () => props.tab.sessionId,
  () => void render(),
)
</script>

<template>
  <div class="md-view">
    <div v-if="error" class="error-tip">{{ error }}</div>
    <!-- 渲染输出已经 renderer 内 DOMPurify 强制消毒，无绕过路径 -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <article class="md-body" v-html="html" />
  </div>
</template>

<style scoped lang="scss">
@use './MarkdownView.scss';
</style>
