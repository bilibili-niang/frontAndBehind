<script setup lang="ts">
/**
 * P2 三栏工作台骨架（E1 §2/§4）：
 * 顶部工具栏 48 + 左栏 260（可折叠）+ 中部 flex + 右栏 360（阶段 3 接详情）+ 状态栏 28。
 * 四态矩阵按 E1 §5；中部清单/图内容自阶段 3 填充（本阶段为统计占位 + 扫描遮罩）。
 */
import { computed, ref } from 'vue'
import { useProjectStore } from '../stores/project'

const store = useProjectStore()
// E1 §4.2/§4.3：折叠与视图切换自阶段 3 接入交互，当前先声明状态占位
const leftCollapsed = ref(false)
void leftCollapsed.value
const activeView = ref<'list' | 'graph'>('list')
void activeView.value

const stageLabel = computed(() => {
  const stage = store.progress?.stage
  const names: Record<string, string> = {
    parse: '解析文件',
    symbols: '提取符号',
    references: '构建引用',
    analysis: '结论分析',
    persist: '写入索引',
  }
  return stage ? names[stage] ?? stage : ''
})

function closeProject(): void {
  store.closeProject()
}
</script>

<template>
  <div class="workspace">
    <header class="workspace__toolbar">
      <button class="ws-btn" @click="closeProject">{{ store.projectName }}</button>
      <button
        v-if="store.phase === 'scanning'"
        class="ws-btn"
        @click="store.cancelScan()"
      >
        取消
      </button>
      <button v-else class="ws-btn ws-btn--primary" @click="store.startScan()">
        {{ store.stats ? '重新扫描' : '开始扫描' }}
      </button>
      <span class="workspace__spacer" />
      <span class="ws-hint">阶段 2 骨架 · 图与清单视图自阶段 3 接入</span>
    </header>

    <div class="workspace__body">
      <aside class="workspace__left">
        <p class="ws-section-title">文件</p>
        <p v-if="store.stats" class="ws-metric">{{ store.stats.files }} 文件</p>
        <p v-else class="ws-muted">扫描后展示</p>
      </aside>

      <main class="workspace__center">
        <template v-if="store.phase === 'scanning'">
          <div class="workspace__scanning">
            <p class="ws-section-title">{{ stageLabel }}…</p>
            <p class="ws-metric">
              {{ store.progress?.current ?? 0 }} / {{ store.progress?.total ?? 0 }}
            </p>
            <p class="ws-muted">{{ store.progress?.file }}</p>
          </div>
        </template>
        <template v-else-if="store.stats">
          <div class="ws-summary">
            <p>{{ store.stats.files }} 文件 · {{ store.stats.symbols }} 符号 · {{ store.stats.edges }} 边</p>
            <p>
              未引用文件 <strong>{{ store.stats.issues.unreferencedFile }}</strong>
              · 未引用导出 <strong>{{ store.stats.issues.unreferencedExport }}</strong>
            </p>
            <p class="ws-muted">图形化视图与清单明细自阶段 3 接入</p>
          </div>
        </template>
        <template v-else>
          <div class="workspace__scanning">
            <p class="ws-muted">点「开始扫描」分析当前项目</p>
          </div>
        </template>
      </main>

      <aside class="workspace__right">
        <p class="ws-section-title">详情</p>
        <p class="ws-muted">阶段 3 接入</p>
      </aside>
    </div>

    <footer class="workspace__status">
      <span v-if="store.stats">
        {{ store.stats.files }} 文件 · {{ store.stats.symbols }} 符号 · {{ store.stats.edges }} 边
        · 未引用文件 {{ store.stats.issues.unreferencedFile }} · 未引用导出 {{ store.stats.issues.unreferencedExport }}
      </span>
      <span v-else>就绪</span>
    </footer>
  </div>
</template>

<style lang="scss" scoped>
.workspace {
  display: flex;
  flex-direction: column;
  height: 100vh;

  &__toolbar {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 2);
    height: 48px;
    padding: 0 calc(var(--spacing) * 3);
    border-bottom: 1px solid var(--color-border-base);
  }

  &__spacer {
    flex: 1;
  }

  &__body {
    display: flex;
    flex: 1;
    min-height: 0;
  }

  &__left,
  &__right {
    width: 260px;
    padding: calc(var(--spacing) * 2);
    border-right: 1px solid var(--color-border-base);
  }

  &__right {
    width: 360px;
    border-right: 0;
    border-left: 1px solid var(--color-border-base);
  }

  &__center {
    flex: 1;
    min-width: 0;
  }

  &__scanning,
  &__center .ws-summary {
    display: grid;
    place-content: center;
    min-height: 60vh;
    gap: calc(var(--spacing) * 1);
    text-align: center;
  }

  &__status {
    display: flex;
    align-items: center;
    height: 28px;
    padding: 0 calc(var(--spacing) * 3);
    border-top: 1px solid var(--color-border-base);
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.8125rem);
  }
}

.ws-btn {
  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.ws-btn--primary {
  background: var(--ice-color-primary, #4b5bd6);
  border-color: transparent;
  color: #fff;
}

.ws-section-title {
  margin: 0 0 calc(var(--spacing) * 2);
  font-weight: 600;
}

.ws-metric {
  font-size: 1.5rem;
}

.ws-muted {
  color: var(--color-text-tertiary);
}

.ws-hint {
  color: var(--color-text-tertiary);
  font-size: var(--text-sm, 0.8125rem);
}
</style>
