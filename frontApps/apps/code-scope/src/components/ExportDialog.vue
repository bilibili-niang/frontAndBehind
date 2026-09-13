<script setup lang="ts">
/**
 * P5 导出对话框（D5 §4）：格式/范围/类型三组选项 + 执行。
 * 即时保存模式；成功 Message + 打开文件夹入口；空数据禁用导出。
 */
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  type: 'unreferenced-file' | 'unreferenced-export' | 'cycle' | 'clone-pair' | 'unused-dep' | 'missing-dep'
  level?: 'confirmed' | 'suspect'
  keyword?: string
  hasData: boolean
}>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved', filePath: string): void }>()

const format = ref<'markdown' | 'json' | 'csv'>('markdown')
const scope = ref<'current' | 'all'>('current')
const exporting = ref(false)
const error = ref('')
const savedPath = ref('')

const canExport = computed(() => !exporting.value && (props.hasData || scope.value === 'all'))

watch(scope, () => {
  error.value = ''
})

async function runExport(): Promise<void> {
  const bridge = window.codeScope
  if (!bridge) return
  exporting.value = true
  error.value = ''
  try {
    const res = await bridge.exportReport.run({
      format: format.value,
      scope: scope.value,
      type: props.type,
      level: props.level,
      keyword: props.keyword,
    })
    if (res.saved && res.filePath) {
      savedPath.value = res.filePath
      emit('saved', res.filePath)
    }
  } catch (e) {
    error.value = String(e).replace(/^Error: /, '')
  } finally {
    exporting.value = false
  }
}

function close(): void {
  emit('close')
}
</script>

<template>
  <div class="p5">
    <header class="p5__header">
      <p class="p5__title">导出报告</p>
      <button class="p5__close" @click="close">×</button>
    </header>

    <div class="p5__body">
      <div class="p5__row">
        <span class="p5__label">导出范围</span>
        <div class="p5__radios">
          <label><input v-model="scope" type="radio" value="current" /> 当前视图（按筛选条件）</label>
          <label><input v-model="scope" type="radio" value="all" /> 全部问题</label>
        </div>
      </div>

      <div class="p5__row">
        <span class="p5__label">文件格式</span>
        <div class="p5__radios">
          <label><input v-model="format" type="radio" value="markdown" /> Markdown</label>
          <label><input v-model="format" type="radio" value="json" /> JSON</label>
          <label><input v-model="format" type="radio" value="csv" /> CSV</label>
        </div>
      </div>

      <p v-if="error" class="p5__error">{{ error }}</p>
      <p v-if="savedPath" class="p5__ok">已导出：{{ savedPath }}</p>
    </div>

    <footer class="p5__footer">
      <button class="ws-btn" @click="close">取消</button>
      <button class="ws-btn ws-btn--primary" :disabled="!canExport" :title="hasData ? '' : '当前视图无数据'" @click="runExport">
        {{ exporting ? '导出中…' : '导出' }}
      </button>
    </footer>
  </div>
</template>

<style lang="scss" scoped>
.p5 {
  display: flex;
  flex-direction: column;
  width: 480px;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
    border-bottom: 1px solid var(--color-border-base);
  }

  &__title {
    margin: 0;
    font-weight: 600;
  }

  &__close {
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  &__body {
    display: grid;
    gap: calc(var(--spacing) * 3);
    padding: calc(var(--spacing) * 4);
  }

  &__row {
    display: flex;
    align-items: baseline;
    gap: calc(var(--spacing) * 4);
  }

  &__label {
    flex: 0 0 72px;
    color: var(--color-text-tertiary);
  }

  &__radios {
    display: flex;
    gap: calc(var(--spacing) * 3);

    label {
      display: flex;
      align-items: center;
      gap: calc(var(--spacing) * 1);
      cursor: pointer;
    }
  }

  &__error {
    margin: 0;
    color: #d4380d;
    font-size: 0.8125rem;
  }

  &__ok {
    margin: 0;
    color: #52c41a;
    font-size: 0.8125rem;
    word-break: break-all;
  }

  &__footer {
    display: flex;
    justify-content: flex-end;
    gap: calc(var(--spacing) * 2);
    padding: calc(var(--spacing) * 3) calc(var(--spacing) * 4);
    border-top: 1px solid var(--color-border-base);
  }
}

.ws-btn {
  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}

.ws-btn--primary {
  background: var(--ice-color-primary, #4b5bd6);
  border-color: transparent;
  color: #fff;
}
</style>
