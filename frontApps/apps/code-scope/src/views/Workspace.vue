<script setup lang="ts">
/**
 * P2 三栏工作台（E1 §2/§4 骨架）+ 阶段 3 装配：
 * 顶部工具栏 48 + 左栏 260 + 中部 flex（依赖图 C1 / 清单 D1↔D2）+ 右栏 360（D3 详情）+ 状态栏 28。
 * 四态矩阵按 E1 §5；视图状态为渲染层内存态（F5 viewState 持久化归阶段 4）。
 */
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useProjectStore } from '../stores/project'
import { useViewStateStore } from '../stores/viewState'
import IssuesOverview from '../components/IssuesOverview.vue'
import IssuesTable from '../components/IssuesTable.vue'
import DependencyGraph from '../components/DependencyGraph.vue'
import SymbolGraph from '../components/SymbolGraph.vue'
import FileDetailPanel from '../components/FileDetailPanel.vue'
import ExportDialog from '../components/ExportDialog.vue'
import SettingsDialog from '../components/SettingsDialog.vue'
import LegendPanel from '../components/LegendPanel.vue'

const store = useProjectStore()
const viewState = useViewStateStore()
const { activeView } = storeToRefs(viewState)
const listMode = ref<'overview' | 'table'>('overview')
const activeType = ref<string | null>(null)
const selectedIssue = ref<IssueItemPayload | null>(null)
const overviewRef = ref<InstanceType<typeof IssuesOverview> | null>(null)
const drillFilePath = ref<string | null>(null)
const focusSymbolId = ref<string | null>(null)
const showExport = ref(false)
const showSettings = ref(false)
const showProjects = ref(false)
const recentProjects = ref<ProjectRecordPayload[]>([])
const rescanPending = ref(false)
const showGuide = ref(false)
const guideStep = ref(0)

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

/** 左栏问题行（类型→清单直跳；颜色语义与档位一致） */
const leftRows = computed(() => {
  const issues = store.stats?.issues
  if (!issues) return []
  return [
    { type: 'unreferenced-file', name: '未引用文件', count: issues.unreferencedFile, tone: issues.unreferencedFile > 0 ? 'danger' : 'zero' },
    { type: 'unreferenced-export', name: '未引用导出', count: issues.unreferencedExport, tone: issues.unreferencedExport > 0 ? 'danger' : 'zero' },
    { type: 'cycle', name: '循环依赖', count: issues.cycle, tone: issues.cycle > 0 ? 'danger' : 'zero' },
    { type: 'clone-pair', name: '重复代码', count: issues.clonePair, tone: issues.clonePair > 0 ? 'warning' : 'zero' },
    { type: 'unused-dep', name: '未使用依赖', count: issues.unusedDep, tone: issues.unusedDep > 0 ? 'warning' : 'zero' },
    { type: 'missing-dep', name: '缺失依赖', count: issues.missingDep, tone: issues.missingDep > 0 ? 'warning' : 'zero' },
  ]
})

function openType(type: string): void {
  activeType.value = type
  listMode.value = 'table'
}

function selectIssue(issue: IssueItemPayload): void {
  selectedIssue.value = issue
  // B4 双向联动收尾：清单点环条目 → 自动切图视图（环边已红色高亮）
  if (issue.kind === 'cycle') {
    activeView.value = 'graph'
    drillFilePath.value = null
  }
}

function drillSymbol(filePath: string): void {
  drillFilePath.value = filePath
  focusSymbolId.value = null
}

/** 图视图单击文件节点 → 构造文件级 issue 供右栏详情展示 */
function selectFileFromGraph(filePath: string): void {
  selectedIssue.value = {
    id: filePath,
    kind: 'file',
    level: 'suspect',
    reason: '文件级依赖图节点',
    name: filePath.split('/').pop() ?? filePath,
    filePath,
    refCount: 0,
    dynamicRefCount: 0,
    dynamicRefs: [],
  }
}

function selectSymbol(symbol: { id: string; filePath: string; line: number }): void {
  focusSymbolId.value = symbol.id
  // 联动右栏：查该符号所在文件的 issue 定位（有则选中）
  void symbol
}

async function rescanAndRefresh(): Promise<void> {
  await store.startScan()
  // 扫描完成自动回总览（新结果优先呈现总览卡片）
  listMode.value = 'overview'
  activeType.value = null
  selectedIssue.value = null
  rescanPending.value = false
  overviewRef.value?.refresh()
}

// ---------- E4 设置中心 / E3 项目切换 / F2 引导 ----------
async function openProjects(): Promise<void> {
  showProjects.value = !showProjects.value
  const res = await window.codeScope?.projects.list()
  recentProjects.value = res?.records ?? []
}

async function pickAndSwitch(): Promise<void> {
  showProjects.value = false
  const res = await window.codeScope?.project.selectDirectory()
  if (res?.opened && res.path) await switchProject(res.path)
}

async function switchProject(path: string): Promise<void> {
  showProjects.value = false
  if (path === store.projectPath) return
  // E3 三分支切换：有索引秒开（清单立即呈现，重扫手动）；无索引自动扫
  await window.codeScope?.projects.touch({ path })
  store.closeProject()
  const recent = recentProjects.value.find((p) => p.path === path)
  await store.openProject(path, { useCachedIndex: Boolean(recent?.hasIndex) })
}

async function pinProject(path: string, pinned: boolean): Promise<void> {
  await window.codeScope?.projects.update({ action: pinned ? 'unpin' : 'pin', path })
  const res = await window.codeScope?.projects.list()
  recentProjects.value = res?.records ?? []
}

async function removeProject(path: string): Promise<void> {
  await window.codeScope?.projects.update({ action: 'remove', path })
  const res = await window.codeScope?.projects.list()
  recentProjects.value = res?.records ?? []
}

function onRescanNeeded(): void {
  // E4：需重扫设置变更 → 工具栏小点提示（rescanPending）
  rescanPending.value = true
}

// ---------- F10 性能分级模式（工具栏 Dropdown + 状态栏实际档） ----------
const PERF_OPTIONS = [
  { key: 'auto', name: '自动（按文件数分级）' },
  { key: '0', name: 'L0 全量（所有能力）' },
  { key: '1', name: 'L1 降级（克隆阈值提高）' },
  { key: '2', name: 'L2 最小（禁图/环/克隆）' },
] as const
const perfMode = ref<'auto' | 0 | 1 | 2>('auto')
const perfLocked = ref(false)
const showPerfMenu = ref(false)
const perfConfirmL2 = ref(false)
const perfAlertDismissed = ref(false)

/** 引擎能力名 → 用户可读（F10 §7 能力矩阵口径） */
const SKIPPED_LABELS: Record<string, string> = { cycle: '循环检测', graph: '依赖图', clone: '克隆检测' }

const activeMode = computed<0 | 1 | 2 | null>(() => store.stats?.mode ?? null)
const skippedLabels = computed(() => (store.stats?.skippedByMode ?? []).map((k) => SKIPPED_LABELS[k] ?? k))

async function loadPerfMode(): Promise<void> {
  const res = await window.codeScope?.perf.get()
  if (res) {
    perfMode.value = res.mode
    perfLocked.value = res.locked
  }
}

async function choosePerf(key: string): Promise<void> {
  if (key === '2' && !perfConfirmL2.value) {
    perfConfirmL2.value = true // F10 §4.2：L2 二次确认
    return
  }
  perfConfirmL2.value = false
  showPerfMenu.value = false
  await window.codeScope?.perf.set({
    override: key === 'auto' ? 'auto' : (Number(key) as 0 | 1 | 2),
    locked: key !== 'auto',
  })
  perfMode.value = key === 'auto' ? 'auto' : (Number(key) as 0 | 1 | 2)
  perfLocked.value = key !== 'auto'
  perfAlertDismissed.value = false
  // F10 §5：模式变更即重扫（A3 哈希缓存按文件粒度复用）
  if (store.hasProject) await rescanAndRefresh()
}

function closePerfMenu(): void {
  showPerfMenu.value = false
  perfConfirmL2.value = false
}

// ---------- F1 启动静默检查：有新版时状态栏提示 ----------
const updateAvailable = ref<string | null>(null)

onMounted(() => {
  void window.codeScope?.update.onAvailable((v) => {
    updateAvailable.value = v
  })
})

// ---------- F2 首次引导 ----------
onMounted(async () => {
  void loadPerfMode()
  const state = await window.codeScope?.guide.state()
  if (state && !state.guided) showGuide.value = true
})

async function finishGuide(): Promise<void> {
  showGuide.value = false
  await window.codeScope?.guide.set({ guided: true })
}

async function openSample(): Promise<void> {
  showGuide.value = false
  await window.codeScope?.guide.set({ guided: true })
  const res = await window.codeScope?.sample.prepare()
  if (res) await switchProject(res.path)
}

const GUIDE_STEPS = [
  { title: '选择项目', desc: 'CodeScope 分析任意 JS/TS 项目的未引用代码、循环依赖、重复代码与依赖健康。现在选择一个项目目录开始。', action: 'pick' as const },
  { title: '查看问题', desc: '清单视图展示六类问题，左栏可点击直跳；支持白名单与误报治理，治理后默认隐藏。', action: null },
  { title: '图视图下钻', desc: '依赖图单击节点看详情，双击下钻符号级引用图；导出按钮生成 Markdown/JSON/CSV 报告。', action: null },
  { title: '用示例项目试试', desc: '内置示例项目包含循环依赖、未引用文件与未使用依赖，一键体验完整分析流程。', action: 'sample' as const },
]
</script>

<template>
  <div class="workspace">
    <header class="workspace__toolbar">
      <div class="ws-projects">
        <button class="ws-btn" @click="openProjects">
          {{ store.projectName || '打开项目' }}
        </button>
        <span v-if="rescanPending" class="ws-dot" title="有设置变更待重扫" />
        <div v-if="showProjects" class="ws-projects__menu">
          <button class="ws-projects__item ws-projects__item--action" @click="pickAndSwitch">
            打开其他目录…
          </button>
          <div v-for="project in recentProjects" :key="project.path" class="ws-projects__row">
            <button class="ws-projects__item" :title="project.path" @click="switchProject(project.path)">
              {{ project.name }}
              <span v-if="project.pinned" class="ws-projects__pin">📌</span>
              <span v-if="project.invalid" class="ws-projects__invalid">已失效</span>
            </button>
            <button class="ws-projects__op" @click="pinProject(project.path, Boolean(project.pinned))">
              {{ project.pinned ? '取消固定' : '固定' }}
            </button>
            <button class="ws-projects__op" @click="removeProject(project.path)">移除</button>
          </div>
        </div>
      </div>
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
          :disabled="store.phase === 'scanning' || activeMode === 2"
          :title="activeMode === 2 ? 'L2 最小模式下图视图不可用，请调整性能模式' : undefined"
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
      <div class="ws-perf">
        <button class="ws-btn" @click="showPerfMenu ? closePerfMenu() : (showPerfMenu = true)">
          性能模式：{{ perfMode === 'auto' ? '自动' : `L${perfMode}` }}
        </button>
        <div v-if="showPerfMenu" class="ws-perf__menu">
          <button
            v-for="opt in PERF_OPTIONS"
            :key="opt.key"
            class="ws-perf__item"
            :class="{
              'ws-perf__item--active': perfMode === opt.key,
              'ws-perf__item--confirm': opt.key === '2' && perfConfirmL2,
            }"
            @click="choosePerf(opt.key)"
          >
            <span>{{ opt.key === '2' && perfConfirmL2 ? '确认 L2？图视图将不可用' : (perfMode === opt.key ? '✓ ' : '') + opt.name }}</span>
          </button>
        </div>
      </div>
      <span class="workspace__spacer" />
      <button
        class="ws-btn"
        :disabled="!store.stats || store.phase === 'scanning'"
        @click="showExport = true"
      >
        导出
      </button>
      <button class="ws-btn" @click="showSettings = true">设置</button>
    </header>

    <!-- F10 §4.1 模式提示条：非 L0 且未关闭时明示当前档与影响（降级禁静默铁律） -->
    <div v-if="activeMode !== null && activeMode !== 0 && !perfAlertDismissed" class="ws-perf-alert">
      <span>
        本次分析已进入 L{{ activeMode }}{{ perfLocked ? '（手动锁定）' : '' }}模式{{
          skippedLabels.length > 0 ? `：${skippedLabels.join('、')}已跳过` : ''
        }}。
      </span>
      <button class="ws-perf-alert__action" @click="showPerfMenu = true">调整</button>
      <button class="ws-perf-alert__close" title="本次会话不再提示" @click="perfAlertDismissed = true">×</button>
    </div>

    <div class="workspace__body">
      <aside class="workspace__left">
        <p class="ws-section-title">文件</p>
        <p v-if="store.stats" class="ws-metric">{{ store.stats.files }}</p>
        <p v-else class="ws-muted">扫描后展示</p>
        <template v-if="store.stats">
          <p class="ws-section-title workspace__left-gap">问题（点击查看）</p>
          <button
            v-for="row in leftRows"
            :key="row.type"
            class="ws-issue-line"
            :class="{ 'ws-issue-line--zero': row.count === 0 }"
            @click="row.count > 0 && openType(row.type)"
          >
            <span>{{ row.name }}</span>
            <span class="ws-issue-line__count" :class="`ws-issue-line__count--${row.tone}`">{{ row.count }}</span>
          </button>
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
          <DependencyGraph v-else @drill-symbol="drillSymbol" @select-file="selectFileFromGraph" />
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
      <LegendPanel v-if="store.stats" class="workspace__legend" />
      <span v-if="store.stats">
        {{ store.stats.files }} 文件 · {{ store.stats.symbols }} 符号 · {{ store.stats.edges }} 边
        · 未引用文件 {{ store.stats.issues.unreferencedFile }} · 未引用导出 {{ store.stats.issues.unreferencedExport }}
      </span>
      <span
        v-if="activeMode !== null && activeMode !== 0"
        class="ws-perf-tag"
        :title="skippedLabels.length > 0 ? `已跳过：${skippedLabels.join('、')}` : undefined"
      >
        性能模式 L{{ activeMode }}
      </span>
      <span v-if="perfLocked" class="ws-perf-tag">已手动锁定</span>
      <button v-if="updateAvailable" class="ws-update-hint" @click="showSettings = true">
        新版本 v{{ updateAvailable }} 可用
      </button>
      <span v-if="activeMode === null && !perfLocked && !updateAvailable">就绪</span>
    </footer>

    <div v-if="showExport" class="workspace__modal-mask" @click.self="showExport = false">
      <ExportDialog
        :type="((activeType ?? 'unreferenced-file') as 'unreferenced-file' | 'unreferenced-export' | 'cycle' | 'clone-pair' | 'unused-dep' | 'missing-dep')"
        :level="undefined"
        :keyword="undefined"
        :has-data="Boolean(store.stats) && Object.values(store.stats?.issues ?? {}).some((n) => n > 0)"
        @close="showExport = false"
      />
    </div>

    <div v-if="showSettings" class="workspace__modal-mask" @click.self="showSettings = false">
      <div class="workspace__modal settings-modal">
        <SettingsDialog @close="showSettings = false" @rescan-needed="onRescanNeeded" />
      </div>
    </div>

    <div v-if="showGuide" class="workspace__modal-mask">
      <div class="ws-guide">
        <template v-if="guideStep < GUIDE_STEPS.length">
          <div class="ws-guide__badge">{{ guideStep + 1 }} / {{ GUIDE_STEPS.length }}</div>
          <h3 class="ws-guide__title">{{ GUIDE_STEPS[guideStep]?.title }}</h3>
          <p class="ws-guide__desc">{{ GUIDE_STEPS[guideStep]?.desc }}</p>
          <div class="ws-guide__actions">
            <button class="ws-btn" @click="finishGuide">跳过</button>
            <!-- F2：步骤一/末步的主操作按钮直触发对应动作 -->
            <button
              v-if="GUIDE_STEPS[guideStep]?.action === 'pick'"
              class="ws-btn ws-btn--primary"
              @click="finishGuide(); pickAndSwitch()"
            >
              现在选择
            </button>
            <button
              v-else-if="GUIDE_STEPS[guideStep]?.action === 'sample'"
              class="ws-btn ws-btn--primary"
              @click="openSample"
            >
              打开示例项目
            </button>
            <button v-else class="ws-btn ws-btn--primary" @click="guideStep += 1">下一步</button>
          </div>
        </template>
        <div class="ws-guide__dots">
          <span v-for="i in GUIDE_STEPS.length" :key="i" class="ws-guide__dot" :class="{ 'ws-guide__dot--active': guideStep === i - 1 }" />
        </div>
      </div>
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
    gap: calc(var(--spacing) * 4);
    height: 28px;
    padding: 0 calc(var(--spacing) * 3);
    border-top: 1px solid var(--color-border-base);
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.8125rem);

    .workspace__legend {
      position: relative;

      .legend__body {
        position: absolute;
        bottom: calc(100% + 8px);
        left: 0;
        z-index: 110;
        min-width: 420px;
        background: var(--ice-color-bg-100, #fff);
        box-shadow: 0 8px 24px rgb(0 0 0 / 16%);
      }
    }
  }

  &__modal-mask {
    display: grid;
    position: fixed;
    inset: 0;
    z-index: 100;
    place-content: center;
    background: rgb(0 0 0 / 45%);
  }

  &__modal {
    background: var(--ice-color-bg-100, #fff);
    border-radius: var(--radius-md, 8px);
    box-shadow: 0 8px 32px rgb(0 0 0 / 24%);
  }
}

.settings-modal {
  width: 680px;
  height: 520px;
  padding: calc(var(--spacing) * 4);
}

.ws-projects {
  position: relative;

  &__menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 120;
    display: flex;
    flex-direction: column;
    min-width: 300px;
    max-height: 420px;
    padding: calc(var(--spacing) * 1);
    overflow-y: auto;
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-100, #fff);
    box-shadow: 0 8px 24px rgb(0 0 0 / 16%);
  }

  &__row {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 1);
  }

  &__item {
    flex: 1;
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 1);
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--ice-color-bg-200, rgb(0 0 0 / 6%));
    }

    &--action {
      color: var(--ice-color-primary, #4b5bd6);
    }
  }

  &__op {
    border: 0;
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: 0.75rem;
    cursor: pointer;

    &:hover {
      color: var(--ice-color-primary, #4b5bd6);
    }
  }

  &__pin {
    font-size: 0.75rem;
  }

  &__invalid {
    color: var(--ice-color-warning, #d48806);
    font-size: 0.75rem;
  }
}

.ws-dot {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ice-color-warning, #d48806);
}

.ws-perf {
  position: relative;

  &__menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 120;
    display: flex;
    flex-direction: column;
    min-width: 240px;
    padding: calc(var(--spacing) * 1);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-100, #fff);
    box-shadow: 0 8px 24px rgb(0 0 0 / 16%);
  }

  &__item {
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--ice-color-bg-200, rgb(0 0 0 / 6%));
    }

    &--active {
      color: var(--ice-color-primary, #4b5bd6);
      font-weight: 600;
    }

    &--confirm {
      color: var(--ice-color-warning, #d48806);
      font-weight: 600;
    }
  }
}

.ws-perf-alert {
  display: flex;
  align-items: center;
  gap: calc(var(--spacing) * 2);
  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
  border-bottom: 1px solid var(--ice-color-warning, #d48806);
  background: color-mix(in srgb, var(--ice-color-warning, #d48806) 8%, transparent);
  color: var(--color-text-secondary);
  font-size: var(--text-sm, 0.8125rem);

  &__action {
    border: 0;
    background: transparent;
    color: var(--ice-color-primary, #4b5bd6);
    cursor: pointer;
  }

  &__close {
    margin-left: auto;
    border: 0;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }
}

.ws-update-hint {
  padding: 0 calc(var(--spacing) * 1);
  border: 1px solid var(--ice-color-primary, #4b5bd6);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ice-color-primary, #4b5bd6);
  font-size: 0.75rem;
  cursor: pointer;
}

.ws-perf-tag {
  padding: 0 calc(var(--spacing) * 1);
  border: 1px solid var(--ice-color-warning, #d48806);
  border-radius: var(--radius-sm);
  color: var(--ice-color-warning, #d48806);
  font-size: 0.75rem;
}

.ws-guide {
  display: flex;
  flex-direction: column;
  gap: calc(var(--spacing) * 3);
  width: 420px;
  padding: calc(var(--spacing) * 6);
  border-radius: var(--radius-md, 8px);
  background: var(--ice-color-bg-100, #fff);
  box-shadow: 0 8px 32px rgb(0 0 0 / 24%);

  &__title {
    margin: 0;
    text-align: center;
  }

  &__badge {
    align-self: center;
    padding: 0 calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    color: var(--color-text-tertiary);
    font-size: 0.75rem;
  }

  &__desc {
    margin: 0;
    color: var(--color-text-secondary);
    text-align: center;
  }

  &__actions {
    display: flex;
    justify-content: center;
    gap: calc(var(--spacing) * 3);
  }

  &__dots {
    display: flex;
    justify-content: center;
    gap: calc(var(--spacing) * 1);
  }

  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--color-border-base);

    &--active {
      background: var(--ice-color-primary, #4b5bd6);
    }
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

.ws-issue-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
  margin: 0 0 calc(var(--spacing) * 1);
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font-size: var(--text-sm, 0.8125rem);
  text-align: left;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;

  &:hover {
    background: var(--ice-color-bg-200, rgb(0 0 0 / 5%));
    border-color: var(--color-border-base);
  }

  &--zero {
    opacity: 0.45;
    cursor: default;

    &:hover {
      background: transparent;
      border-color: transparent;
    }
  }

  &__count {
    font-weight: 600;

    &--danger {
      color: var(--ice-color-danger, #d4380d);
    }

    &--warning {
      color: var(--ice-color-warning, #d48806);
    }

    &--zero {
      color: var(--color-text-tertiary);
    }
  }
}

.ws-muted {
  color: var(--color-text-tertiary);
}
</style>
