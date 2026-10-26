<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Tab } from '@/stores/tabs'
import type { LineData, SearchHit } from '@open-it/types'
import { advanceIndex, readLines } from '@/services/bridge'
import { useSettingsStore } from '@/stores/settings'
import { linesInViewport, offsetForLine, totalHeight, visibleRange } from './virtualScroll'
import { grammarLangForFile } from './grammarLang'
import type { TokenLine } from './tokenize/useTokenizer'
import { colorClassId, colorForScope } from './tokenize/theme'
import type { CodeThemeId } from './tokenize/themeRegistry'
import { SearchSessionRunner } from './searchAll'
import { sanitizeHtml } from '../markdown/sanitize'
import ViewerToolbar from '@/app/ViewerToolbar/ViewerToolbar.vue'
import type { ViewerAction } from '@/app/ViewerToolbar/ViewerToolbar.vue'
import { track } from '@/utils/telemetry'
import { reopenWithEncoding } from '@/composables/useFileOpen'

/** 编码切换重开候选（WHATWG label，与 encoding_rs 对齐；v1.5 设计文档 §2 坑 2） */
const ENCODING_OPTIONS = [
  { label: 'UTF-8', value: 'utf-8' },
  { label: 'GB18030（简体中文）', value: 'gb18030' },
  { label: 'Big5（繁体中文）', value: 'big5' },
  { label: 'Shift JIS（日文）', value: 'shift_jis' },
  { label: 'EUC-KR（韩文）', value: 'euc-kr' },
  { label: 'Windows-1252（西文）', value: 'windows-1252' },
  { label: 'UTF-16LE', value: 'utf-16le' },
  { label: 'UTF-16BE', value: 'utf-16be' },
] as const

function onEncodingChange(event: Event): void {
  const label = (event.target as HTMLSelectElement).value
  void reopenWithEncoding(props.tab.path, label)
}

/** 操作栏编码循环：UTF-8 → GB18030 → UTF-8 */
function cycleEncoding(): void {
  const next = (props.tab.encoding ?? 'UTF-8').toUpperCase().includes('GB') ? 'utf-8' : 'gb18030'
  void reopenWithEncoding(props.tab.path, next)
}

const props = defineProps<{ tab: Tab }>()
const settings = useSettingsStore()

const LINE_OVERSCAN = 30
const SEARCH_BUDGET = 16 * 1024 * 1024

const lineHeight = computed(() => settings.fontSize + 7)
const scroller = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)

// Ctrl+F（useShortcuts 统一分发）：聚焦搜索框
function onFocusSearch(): void {
  searchInput.value?.focus()
}
window.addEventListener('openit/focus-search', onFocusSearch)
const scrollTop = ref(0)
const viewportH = ref(600)
const lines = ref(new Map<number, LineData>())
const lineCount = ref(0)
const lineCountKnown = ref(false)
const sessionError = ref<string | null>(props.tab.error)

// ---- M2 着色（ADR-012 双槽：按外壳明暗取对应主题） ----
const tokenLines = ref(new Map<number, TokenLine>())
const themeRules = ref<Awaited<ReturnType<typeof ensureThemeCss>> | null>(null)
const shellDark = ref(document.documentElement.dataset.theme === 'dark')

function currentCodeThemeId(): CodeThemeId {
  return (shellDark.value ? settings.codeThemeDark : settings.codeThemeLight) as CodeThemeId
}

// 切槽：清 token 缓存（色值→class 映射变化）并重着色可见区
let switchSeq = 0
async function applyCodeTheme(): Promise<void> {
  const seq = ++switchSeq
  const { ensureThemeCss } = await loadTokenizer()
  const theme = await ensureThemeCss(currentCodeThemeId())
  if (seq !== switchSeq) return
  themeRules.value = theme
  tokenLines.value = new Map()
  const start = Math.floor(scrollTop.value / lineHeight.value)
  const end = start + linesInViewport(viewportH.value, lineHeight.value)
  tokenizerReady.value = false
  await tokenizeVisible(start, end)
}

function onShellThemeChanged(e: Event): void {
  const dark = (e as CustomEvent<{ dark: boolean }>).detail.dark
  if (dark === shellDark.value) return
  shellDark.value = dark
  if (tokenizerReady.value) void applyCodeTheme()
}
window.addEventListener('openit/theme-changed', onShellThemeChanged)

function tokClass(scopes: string[]): string | null {
  const theme = themeRules.value
  if (!theme) return null
  const color = colorForScope(theme, scopes)
  return color ? colorClassId(color) : null
}

let tokenizeSeq = 0
const tokenizerReady = ref(false)

// 引擎链（vscode-textmate + oniguruma wasm ~600KB）走动态 import，独立 chunk 懒加载
type TokenizerModule = typeof import('./tokenize/useTokenizer')
let tokenizerModule: TokenizerModule | null = null
async function loadTokenizer(): Promise<TokenizerModule> {
  if (!tokenizerModule) {
    tokenizerModule = await import('./tokenize/useTokenizer')
  }
  return tokenizerModule
}

async function tokenizeVisible(start: number, end: number): Promise<void> {
  const lang = grammarLangForFile(props.tab.name)
  if (!lang || !props.tab.sessionId) return
  const seq = ++tokenizeSeq
  const missing: [number, string][] = []
  for (let n = start; n < end; n += 1) {
    const line = lines.value.get(n)
    if (line && !tokenLines.value.has(n)) missing.push([n, line.text])
  }
  if (!missing.length) return
  const { getTokenizerEngine, ensureThemeCss, getCodeTheme } = await loadTokenizer()
  const engine = await getTokenizerEngine()
  if (!tokenizerReady.value) {
    if (!(await engine.setGrammar(lang))) return // 无语法包 → 纯文本
    await ensureThemeCss(currentCodeThemeId())
    themeRules.value = await getCodeTheme(currentCodeThemeId())
    tokenizerReady.value = true
  }
  // 连续段 tokenize（可见区天然连续；分段的段单独跑）
  const segs: [number, string[]][] = []
  let cur: [number, string[]] | null = null
  for (const [n, text] of missing) {
    if (cur && cur[0] + cur[1].length === n) cur[1].push(text)
    else {
      cur = [n, [text]]
      segs.push(cur)
    }
  }
  const fetchText = async (from: number, count: number) => {
    const batch = await readLines(props.tab.sessionId!, from, count)
    return batch.map((l) => l.text)
  }
  for (const [segStart, segTexts] of segs) {
    const out = await engine.tokenizeRange(segStart, segTexts, fetchText)
    if (seq !== tokenizeSeq) return // 新请求接管
    for (const tl of out) tokenLines.value.set(tl.lineNo, tl)
  }
}

// ---- 虚拟滚动（M1 已交付，复用） ----
const displayRange = computed(() =>
  visibleRange({
    lineHeight: lineHeight.value,
    viewportHeight: viewportH.value,
    scrollTop: scrollTop.value,
    totalLines: lineCount.value,
    overscanLines: LINE_OVERSCAN,
  }),
)

const renderedLines = computed(() => {
  const out: LineData[] = []
  for (let n = displayRange.value.start; n < displayRange.value.end; n += 1) {
    const line = lines.value.get(n)
    if (line) out.push(line)
  }
  return out
})

let indexTimer: number | null = null
let loadSeq = 0

async function ensureLines(start: number, end: number): Promise<void> {
  if (!props.tab.sessionId || end <= start) return
  const missing: number[] = []
  for (let n = start; n < end; n += 1) {
    if (!lines.value.has(n)) missing.push(n)
  }
  if (!missing.length) return
  const from = missing[0]
  let to = from + 1
  while (missing.includes(to)) to += 1
  const seq = ++loadSeq
  try {
    const batch = await readLines(props.tab.sessionId, from, to - from)
    if (seq !== loadSeq) return
    for (const line of batch) lines.value.set(line.n, line)
  } catch (e: unknown) {
    sessionError.value = e instanceof Error ? e.message : String(e)
    return
  }
  void tokenizeVisible(from, from + (to - from))
}

function onScroll(): void {
  if (!scroller.value) return
  scrollTop.value = scroller.value.scrollTop
  const r = displayRange.value
  void ensureLines(r.start, r.end)
}

function measure(): void {
  if (!scroller.value) return
  viewportH.value = scroller.value.clientHeight
  const r = displayRange.value
  void ensureLines(r.start, r.end)
}

function startIndexPolling(): void {
  if (!props.tab.sessionId || lineCountKnown.value) return
  indexTimer = window.setInterval(async () => {
    if (!props.tab.sessionId) return
    try {
      const p = await advanceIndex(props.tab.sessionId)
      if (p.done) {
        lineCount.value = p.indexedLines
        lineCountKnown.value = true
        if (indexTimer) window.clearInterval(indexTimer)
        indexTimer = null
      } else {
        lineCount.value = Math.max(lineCount.value, p.indexedLines)
      }
    } catch {
      if (indexTimer) window.clearInterval(indexTimer)
      indexTimer = null
    }
  }, 300)
}

// ---- HTML 渲染预览（默认文本；操作栏切渲染，DOMPurify 消毒 + sandbox srcdoc） ----
const isHtmlFile = computed(() => /\.html?$/i.test(props.tab.name))
const htmlRender = ref(false)
const renderedHtml = ref('')

const toolbarActions = computed<ViewerAction[]>(() => {
  const actions: ViewerAction[] = []
  // 编码循环切换（UTF-8 ⇄ GB18030 家族；换行开关）
  actions.push({
    id: 'encoding',
    label: `${props.tab.encoding ?? 'UTF-8'} ⇄`,
    title: '编码切换重开（UTF-8 ⇄ GB18030）',
    onClick: () => void cycleEncoding(),
  })
  if (!htmlRender.value) {
    actions.push({
      id: 'wrap',
      label: '换行',
      title: '自动换行开关',
      active: settings.lineWrap,
      onClick: () => settings.toggleLineWrap(),
    })
  }
  if (isHtmlFile.value) {
    actions.push({
      id: 'render-html',
      label: htmlRender.value ? '看源码' : '渲染网页',
      title: 'HTML 渲染预览（DOMPurify 消毒）',
      active: htmlRender.value,
      onClick: () => void toggleHtmlRender(),
    })
  }
  return actions
})

async function toggleHtmlRender(): Promise<void> {
  if (htmlRender.value) {
    htmlRender.value = false
    return
  }
  // 取全文（HTML 文件通常小；行协议取前 2000 行拼回）
  if (!props.tab.sessionId) return
  const batch = await readLines(props.tab.sessionId, 0, 2000)
  renderedHtml.value = sanitizeHtml(batch.map((l) => l.text).join('\n'))
  htmlRender.value = true
}

// ---- M3 搜索面板 ----
const searchQuery = ref('')
const searching = ref(false)
const searchHits = ref<SearchHit[]>([])
const searchDone = ref(false)
let searchRunner: SearchSessionRunner | null = null

function jumpTo(hit: SearchHit): void {
  if (hit.line !== null && scroller.value) {
    scroller.value.scrollTop = hit.line * lineHeight.value
    onScroll()
  }
}

async function runSearch(): Promise<void> {
  if (!props.tab.sessionId || !searchQuery.value.trim() || searching.value) return
  const searchStart = performance.now()
  searchRunner?.abort()
  const runner = new SearchSessionRunner(props.tab.sessionId, searchQuery.value, SEARCH_BUDGET, 100)
  searchRunner = runner
  searching.value = true
  searchHits.value = []
  searchDone.value = false
  try {
    for (;;) {
      const round = await runner.nextRound()
      searchHits.value.push(...round.hits)
      if (round.done || runner.isAborted()) break
    }
  } catch (e: unknown) {
    sessionError.value = e instanceof Error ? e.message : String(e)
  } finally {
    searchDone.value = true
    searching.value = false
    track({ type: 'search', ms: Math.round(performance.now() - searchStart), hits: searchHits.value.length })
  }
}

function stopSearch(): void {
  searchRunner?.abort()
}

async function onSearchEnter(): Promise<void> {
  await runSearch()
  const first = searchHits.value.find((h) => h.line !== null)
  if (first) jumpTo(first)
}

async function init(): Promise<void> {
  await nextTick()
  measure()
  if (!props.tab.sessionId) {
    sessionError.value = props.tab.error ?? '会话未建立'
    return
  }
  const initial = linesInViewport(viewportH.value, lineHeight.value) + LINE_OVERSCAN
  const first = await readLines(props.tab.sessionId, 0, initial)
  for (const line of first) lines.value.set(line.n, line)
  const known = first.length < initial
  lineCount.value = first.length
  lineCountKnown.value = known
  if (!known) startIndexPolling()
  void tokenizeVisible(0, initial)
}

onMounted(() => void init())

// 会话 id 异步回填（openSession 完成晚于组件挂载）：重跑 init 清掉「会话未建立」红条
watch(
  () => props.tab.sessionId,
  (v, old) => {
    if (v && !old) {
      sessionError.value = null
      void init()
    }
  },
)

onBeforeUnmount(() => {
  window.removeEventListener('openit/focus-search', onFocusSearch)
  window.removeEventListener('openit/theme-changed', onShellThemeChanged)
  if (indexTimer) window.clearInterval(indexTimer)
  searchRunner?.abort()
})

watch(
  () => props.tab.sessionId,
  () => {
    lines.value = new Map()
    tokenLines.value = new Map()
    lineCount.value = 0
    lineCountKnown.value = false
    tokenizerReady.value = false
    void init()
  },
)
</script>

<template>
  <div class="text-view">
    <div class="search-bar">
      <ViewerToolbar v-if="toolbarActions.length" :actions="toolbarActions" />
      <input
        ref="searchInput"
        v-model="searchQuery"
        class="search-input"
        type="text"
        placeholder="全文搜索（回车全量搜索并跳首个命中）…"
        :disabled="searching"
        @keydown.enter="onSearchEnter"
      />
      <button v-if="searching" class="ghost-btn" @click="stopSearch">停止</button>
      <select
        class="encoding-select"
        title="编码切换重开"
        :value="props.tab.encoding ?? 'utf-8'"
        @change="onEncodingChange"
      >
        <option v-for="opt in ENCODING_OPTIONS" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </select>
      <span v-if="lineCountKnown" class="line-stat">{{ lineCount }} 行</span>
      <span v-else class="line-stat pending">≥ {{ lineCount }} 行（统计中…）</span>
    </div>

    <div v-if="searching || searchDone" class="search-panel">
      <div class="search-summary">
        <template v-if="searching">搜索中… 已命中 {{ searchHits.length }} 个</template>
        <template v-else>共 {{ searchHits.length }} 个命中</template>
      </div>
      <ul class="hit-list">
        <li v-for="(hit, i) in searchHits.slice(0, 200)" :key="i" class="hit-item" @click="jumpTo(hit)">
          <span class="hit-line">{{
            hit.line === null ? `0x${hit.byteOffset.toString(16)}` : `行 ${hit.line + 1}`
          }}</span>
          <span class="hit-preview">{{ hit.preview }}</span>
        </li>
      </ul>
      <p v-if="searchHits.length > 200" class="hit-more">仅显示前 200 个，总数 {{ searchHits.length }}</p>
    </div>

    <div v-if="sessionError" class="error-tip">{{ sessionError }}</div>

    <iframe
      v-if="htmlRender"
      class="html-preview"
      :srcdoc="renderedHtml"
      sandbox="allow-same-origin"
      title="HTML 渲染预览"
    ></iframe>
    <div
      v-else
      ref="scroller"
      class="code-scroller code-theme"
      :class="{ wrap: settings.lineWrap }"
      @scroll.passive="onScroll"
    >
      <div class="code-canvas" :style="{ height: `${totalHeight(lineCount, lineHeight)}px` }">
        <div
          v-for="line in renderedLines"
          :key="line.n"
          class="code-line"
          :style="{ top: `${offsetForLine(line.n, lineHeight)}px` }"
        >
          <span class="lineno">{{ line.n + 1 }}</span>
          <span v-if="tokenLines.get(line.n)" class="code-text">
            <span
              v-for="(tok, i) in tokenLines.get(line.n)!.tokens"
              :key="i"
              :class="tokClass(tok.scopes) ?? undefined"
              >{{ line.text.slice(tok.start, tok.end) }}</span
            >
          </span>
          <span v-else class="code-text"
            >{{ line.text }}<i v-if="line.truncated" class="trunc-mark"> ⋯ 此行超长，可按 hex 查看</i></span
          >
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './TextView.scss';
</style>
