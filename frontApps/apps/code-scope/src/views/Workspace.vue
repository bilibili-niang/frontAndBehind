<script setup lang="ts">
/**
 * P2 三栏工作台（E1 §2/§4 骨架）+ 阶段 3 装配：
 * 顶部工具栏 48 + 左栏 260 + 中部 flex（依赖图 C1 / 清单 D1↔D2）+ 右栏 360（D3 详情）+ 状态栏 28。
 * 四态矩阵按 E1 §5；视图状态为渲染层内存态（F5 viewState 持久化归阶段 4）。
 */
import { computed, ref } from 'vue'
import { useProjectStore } from '../stores/project'
import { useViewStateStore } from '../stores/viewState'
import IssuesOverview from '../components/IssuesOverview.vue'
import IssuesTable from '../components/IssuesTable.vue'
import DependencyGraph from '../components/DependencyGraph.vue'
import SymbolGraph from '../components/SymbolGraph.vue'
import FileDetailPanel from '../components/FileDetailPanel.vue'
import ExportDialog from '../components/ExportDialog.vue'

const store = useProjectStore()
const viewState = useViewStateStore()
const activeView = viewState.activeView
const listMode = ref<'overview' | 'table'>('overview')
const activeType = ref<string | null>(null)
const selectedIssue = ref<IssueItemPayload | null>(null)
const overviewRef = ref<InstanceType<typeof IssuesOverview> | null>(null)
const drillFilePath = ref<string | null>(null)
const focusSymbolId = ref<string | null>(null)
const showExport = ref(false)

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

function openType(type: string): void {
  activeType.value = type
  listMode.value = 'table'
}

function selectIssue(issue: IssueItemPayload): void {
  selectedIssue.value = issue
}

function drillSymbol(filePath: string): void {
  drillFilePath.value = filePath
  focusSymbolId.value = null
}

function selectSymbol(symbol: { id: string; filePath: string; line: number }): void {
  focusSymbolId.value = symbol.id
  // 联动右栏：查该符号所在文件的 issue 定位（有则选中）
  void symbol
}

async function rescanAndRefresh(): Promise<void> {
  await store.startScan()
  listMode.value = 'overview'
  activeType.value = null
  selectedIssue.value = null
  overviewRef.value?.refresh()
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
      <button v-else class="ws-btn ws-btn--primary" @click="rescanAndRefresh">
        {{ store.stats ? '重新扫描' : '开始扫描' }}
      </button>
      <div
        class="ws-seg"
        :class="{ 'ws-seg--disabled': store.phase === 'scanning' }"
        role="tablist"
      >
        <button
          class="ws-seg__item"
          :class="{ 'ws-seg__item--active': activeView === 'graph' }"
          :disabled="store.phase === 'scanning'"
          @click="activeView = 'graph'"
        >
          依赖图
        </button>
        <button
          class="ws-seg__item"
          :class="{ 'ws-seg__item--active': activeView === 'list' }"
          :disabled="store.phase === 'scanning'"
          @click="activeView = 'list'"
        >
          清单
        </button>
      </div>
      <span class="workspace__spacer" />
      <button
        class="ws-btn"
        :disabled="!store.stats || store.phase === 'scanning'"
        @click="showExport = true"
      >
        导出
      </button>
    </header>

    <div class="workspace__body">
      <aside class="workspace__left">
        <p class="ws-section-title">文件</p>
        <p v-if="store.stats" class="ws-metric">{{ store.stats.files }}</p>
        <p v-else class="ws-muted">扫描后展示</p>
        <template v-if="store.stats">
          <p class="ws-section-title workspace__left-gap">问题</p>
          <p class="ws-line">未引用文件 {{ store.stats.issues.unreferencedFile }}</p>
          <p class="ws-line">未引用导出 {{ store.stats.issues.unreferencedExport }}</p>
        </template>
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
        <template v-else-if="store.stats && activeView === 'graph'">
          <SymbolGraph
            v-if="drillFilePath"
            :file-path="drillFilePath"
            :symbol-id="focusSymbolId"
            @select-symbol="selectSymbol"
            @back="drillFilePath = null"
          />
          <DependencyGraph v-else @drill-symbol="drillSymbol" />
        </template>
        <template v-else-if="store.stats && activeView === 'list'">
          <IssuesOverview
            v-if="listMode === 'overview'"
            ref="overviewRef"
            @open="openType"
          />
          <IssuesTable
            v-else
            :type="activeType ?? ''"
            :project-root="store.projectPath"
            @select="selectIssue"
            @back="listMode = 'overview'"
          />
        </template>
        <template v-else>
          <div class="workspace__scanning">
            <p class="ws-muted">点「开始扫描」分析当前项目</p>
          </div>
        </template>
      </main>

      <aside class="workspace__right">
        <FileDetailPanel
          :issue="selectedIssue"
          :project-root="store.projectPath"
        />
      </aside>
    </div>

    <footer class="workspace__status">
      <span v-if="store.stats">
        {{ store.stats.files }} 文件 · {{ store.stats.symbols }} 符号 · {{ store.stats.edges }} 边
        · 未引用文件 {{ store.stats.issues.unreferencedFile }} · 未引用导出 {{ store.stats.issues.unreferencedExport }}
      </span>
      <span v-else>就绪</span>
    </footer>

    <div v-if="showExport" class="workspace__modal-mask" @click.self="showExport = false">
      <ExportDialog
        :type="((activeType === 'unreferenced-export' ? 'unreferenced-export' : 'unreferenced-file') as 'unreferenced-file' | 'unreferenced-export')"
        :level="undefined"
        :keyword="undefined"
        :has-data="(store.stats?.issues.unreferencedFile ?? 0) + (store.stats?.issues.unreferencedExport ?? 0) > 0"
        @close="showExport = false"
      />
    </div>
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

  &__left-gap {
    margin-top: calc(var(--spacing) * 4);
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
    display: flex;
    flex-direction: column;
  }

  &__scanning {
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

  &__modal-mask {
    display: grid;
    position: fixed;
    inset: 0;
    z-index: 100;
    place-content: center;
    background: rgb(0 0 0 / 45%);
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

.ws-seg {
  display: flex;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  overflow: hidden;

  &--disabled {
    opacity: 0.5;
  }

  &__item {
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &:disabled {
      cursor: not-allowed;
    }

    &--active {
      background: var(--ice-color-primary, #4b5bd6);
      color: #fff;
    }
  }
}

.ws-section-title {
  margin: 0 0 calc(var(--spacing) * 2);
  font-weight: 600;
}

.ws-metric {
  font-size: 1.5rem;
}

.ws-line {
  margin: 0 0 calc(var(--spacing) * 1);
}

.ws-muted {
  color: var(--color-text-tertiary);
}
</style>
