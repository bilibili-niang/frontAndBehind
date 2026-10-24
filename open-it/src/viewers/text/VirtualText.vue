<script setup lang="ts">
// 虚拟文本视图（虚拟文本视图设计 §5）：等高行 + 绝对定位，DOM 只常驻可见区。
// 字节在 Rust mmap 里，这里只持有视口 ±1 屏的行文本；着色走 tokenize worker
// （文本先出、颜色后到，VS Code 本尊同款）。
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { commands, type Line, type SearchHit } from "../../../packages/types/bindings";
import {
  initTokenizer,
  langByPath,
  tokenizeLines,
  type TokenSpan,
} from "./tokenize/client";

const props = defineProps<{
  sessionId: number;
  path: string;
  initialLines: Line[];
  indexedLines: number;
  indexedDone: boolean;
}>();

const LINE_HEIGHT = 20;
const OVERSCAN = 30;

const container = ref<HTMLElement | null>(null);
const scrollTop = ref(0);
const clientH = ref(600);
const totalLines = ref(props.indexedLines);
const indexDone = ref(props.indexedDone);
const linesByN = ref(new Map<number, Line>());
const tokensByN = ref(new Map<number, TokenSpan[]>());
let requestedKey = "";
let tokenKey = "";
let rafPending = false;

for (const l of props.initialLines) {
  linesByN.value.set(l.n, l);
}

const langId = langByPath(props.path);

async function ensureTokenizer(): Promise<void> {
  if (!langId) return;
  await initTokenizer(langId);
  // 首屏行也送着色
  void colorize(0, props.initialLines.map((l) => l.text));
}

void ensureTokenizer();

const firstVisible = computed(() => Math.floor(scrollTop.value / LINE_HEIGHT));
const visibleCount = computed(() => Math.ceil(clientH.value / LINE_HEIGHT) + 1);

function scheduleSync() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    void syncLines();
  });
}

async function syncLines() {
  if (!container.value) return;
  scrollTop.value = container.value.scrollTop;
  clientH.value = container.value.clientHeight;
  const start = Math.max(0, firstVisible.value - OVERSCAN);
  const count = visibleCount.value + OVERSCAN * 2;
  const key = `${props.sessionId}:${start}:${count}`;
  if (key === requestedKey) return;
  requestedKey = key;
  const lines = await commands.sessionLines(props.sessionId, start, count);
  if (lines.status !== "ok") return;
  const map = new Map<number, Line>();
  for (const l of lines.data) map.set(l.n, l);
  // 保留首屏行供向上回滚 instant 命中
  for (const [n, l] of linesByN.value) {
    if (n < props.initialLines.length) map.set(n, l);
  }
  linesByN.value = map;
  void colorize(start, lines.data.map((l) => l.text));
}

async function colorize(start: number, texts: string[]): Promise<void> {
  if (!langId || texts.length === 0) return;
  const key = `${props.sessionId}:${start}:${texts.length}`;
  tokenKey = key;
  const res = await tokenizeLines(start, texts);
  if (!res || tokenKey !== key) return;
  const map = new Map<number, TokenSpan[]>();
  // 保留视口附近 ±2 屏以外的旧着色会裁掉——只保留本窗口的，内存有界
  for (const [n, spans] of tokensByN.value) {
    if (n < start - OVERSCAN * 2 || n > start + texts.length + OVERSCAN * 2) continue;
    map.set(n, spans);
  }
  res.spans.forEach((spans, i) => {
    if (spans.length > 0) map.set(start + i, spans);
  });
  tokensByN.value = map;
}

async function pollStatus() {
  const status = await commands.sessionStatus(props.sessionId);
  if (status.status !== "ok") return;
  totalLines.value = status.data.indexed_lines;
  indexDone.value = status.data.done;
}

interface Row {
  n: number;
  line: Line | undefined;
  spans: TokenSpan[] | undefined;
}

const rowRange = computed<Row[]>(() => {
  const from = Math.max(0, firstVisible.value);
  const to = Math.min(totalLines.value, firstVisible.value + visibleCount.value);
  const rows: Row[] = [];
  for (let n = from; n < to; n++) {
    rows.push({ n, line: linesByN.value.get(n), spans: tokensByN.value.get(n) });
  }
  return rows;
});

function segmentText(row: Row, span: TokenSpan): string {
  return (row.line?.text ?? "").slice(span[0], span[1]);
}

function onScroll() {
  scheduleSync();
}

function onResize() {
  scheduleSync();
}

let pollTimer: number | undefined;

// —— 全文搜索（M3）：Ctrl+F 开关、回车执行、分页游标、点击跳转 ——
const searchOpen = ref(false);
const query = ref("");
const hits = ref<SearchHit[]>([]);
const searchState = ref<"idle" | "running" | "done" | "error">("idle");
const searchError = ref("");
const activeHit = ref(-1);
let nextLine = 0;
let searchSeq = 0;

async function runSearch(fresh: boolean): Promise<void> {
  if (!query.value || searchState.value === "running") return;
  const seq = ++searchSeq;
  searchState.value = "running";
  if (fresh) {
    hits.value = [];
    activeHit.value = -1;
    nextLine = 0;
  }
  const res = await commands.sessionSearch(props.sessionId, query.value, nextLine, 200);
  if (seq !== searchSeq) return;
  if (res.status !== "ok") {
    searchState.value = "error";
    searchError.value = res.error;
    return;
  }
  hits.value = [...hits.value, ...res.data.hits];
  nextLine = res.data.next_line ?? nextLine;
  searchState.value = res.data.done ? "done" : "idle";
}

function toggleSearch() {
  searchOpen.value = !searchOpen.value;
  if (searchOpen.value) {
    requestAnimationFrame(() => {
      document.getElementById("oi-search-input")?.focus();
    });
  }
}

function gotoHit(hit: SearchHit): void {
  activeHit.value = hits.value.indexOf(hit);
  const target = hit.line * LINE_HEIGHT - (container.value?.clientHeight ?? 600) / 2;
  container.value?.scrollTo({ top: Math.max(0, target) });
  scheduleSync();
}

function onSearchKeydown(e: KeyboardEvent): void {
  if (e.key === "Enter") {
    e.preventDefault();
    void runSearch(true);
  } else if (e.key === "Escape") {
    searchOpen.value = false;
  }
}

function onGlobalKeydown(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
    e.preventDefault();
    toggleSearch();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onGlobalKeydown);
  void syncLines();
  if (!indexDone.value) {
    pollTimer = window.setInterval(() => {
      void pollStatus().then(() => {
        if (indexDone.value && pollTimer !== undefined) {
          window.clearInterval(pollTimer);
          pollTimer = undefined;
        }
      });
    }, 400);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onGlobalKeydown);
  if (pollTimer !== undefined) window.clearInterval(pollTimer);
  void commands.sessionClose(props.sessionId);
});
</script>

<template>
  <div class="viewer">
    <div class="statusbar">
      <span>共 {{ indexDone ? "" : "≥ " }}{{ totalLines.toLocaleString() }} 行{{ indexDone ? "" : "（统计中…）" }}</span>
      <span v-if="langId" class="lang">{{ langId }}</span>
      <span class="spacer"></span>
      <button class="searchBtn" @click="toggleSearch">搜索（Ctrl+F）</button>
    </div>
    <div v-if="searchOpen" class="searchPanel">
      <div class="searchBar">
        <input
          id="oi-search-input"
          v-model="query"
          placeholder="全文搜索…（回车执行，Esc 关闭）"
          @keydown="onSearchKeydown"
        />
        <span v-if="searchState === 'done'" class="hitCount">{{ hits.length }} 处</span>
        <span v-else-if="searchState === 'running'" class="hitCount">搜索中…</span>
        <span v-else-if="searchState === 'error'" class="hitError">{{ searchError }}</span>
      </div>
      <div v-if="hits.length > 0" class="hitList">
        <button
          v-for="(hit, i) in hits"
          :key="`${hit.line}-${hit.char_col}-${i}`"
          class="hit"
          :class="{ active: i === activeHit }"
          @click="gotoHit(hit)"
        >
          <span class="hitLine">L{{ hit.line + 1 }}</span>
          <span class="hitPreview">{{ hit.preview }}</span>
        </button>
        <button v-if="searchState !== 'done'" class="moreBtn" @click="runSearch(false)">
          加载更多结果…
        </button>
      </div>
    </div>
    <div ref="container" class="scroll" @scroll="onScroll">
      <div class="canvas" :style="{ height: `${totalLines * LINE_HEIGHT}px` }">
        <div
          v-for="row in rowRange"
          :key="row.n"
          class="row"
          :style="{ top: `${row.n * LINE_HEIGHT}px`, height: `${LINE_HEIGHT}px` }"
        >
          <span class="lineno">{{ row.n + 1 }}</span>
          <span class="text"><template v-if="row.spans"><span
              v-for="(span, i) in row.spans"
              :key="i"
              :style="{
                color: span[2] || 'inherit',
                fontStyle: span[3] & 1 ? 'italic' : undefined,
                fontWeight: span[3] & 2 ? 'bold' : undefined,
              }"
            >{{ segmentText(row, span) }}</span></template><template v-else>{{ row.line?.text ?? "" }}</template><i v-if="row.line?.truncated" class="trunc">　—— 此行超长已截断</i></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.statusbar {
  flex-shrink: 0;
  display: flex;
  gap: var(--oi-space-4);
  padding: var(--oi-space-1) var(--oi-space-4);
  color: var(--oi-fg-muted);
  border-bottom: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
  font-size: 12px;
}

.lang {
  color: var(--oi-accent);
}

.spacer {
  flex: 1;
}

.searchBtn {
  border: none;
  background: none;
  color: var(--oi-fg-muted);
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}

.searchBtn:hover {
  color: var(--oi-fg);
}

.searchPanel {
  flex-shrink: 0;
  border-bottom: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
  max-height: 40%;
  display: flex;
  flex-direction: column;
}

.searchBar {
  display: flex;
  align-items: center;
  gap: var(--oi-space-3);
  padding: var(--oi-space-2) var(--oi-space-4);
}

.searchBar input {
  flex: 1;
  border: 1px solid var(--oi-border);
  border-radius: 6px;
  background: var(--oi-bg);
  color: var(--oi-fg);
  padding: 4px 10px;
  font-size: 13px;
  outline: none;
}

.searchBar input:focus {
  border-color: var(--oi-accent);
}

.hitCount {
  flex-shrink: 0;
  color: var(--oi-fg-muted);
  font-size: 12px;
  white-space: nowrap;
}

.hitError {
  flex-shrink: 0;
  color: #e5484d;
  font-size: 12px;
  white-space: nowrap;
}

.hitList {
  overflow: auto;
  border-top: 1px solid var(--oi-border);
}

.hit {
  display: flex;
  gap: var(--oi-space-3);
  width: 100%;
  text-align: left;
  border: none;
  background: none;
  color: var(--oi-fg);
  padding: 4px var(--oi-space-4);
  cursor: pointer;
  font-family: var(--oi-font-mono);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
}

.hit:hover,
.hit.active {
  background: var(--oi-accent-soft);
}

.hitLine {
  flex-shrink: 0;
  width: 72px;
  color: var(--oi-fg-muted);
  text-align: right;
}

.hitPreview {
  overflow: hidden;
  text-overflow: ellipsis;
}

.moreBtn {
  width: 100%;
  border: none;
  background: none;
  color: var(--oi-accent);
  cursor: pointer;
  padding: 6px;
  font-size: 12px;
}

.scroll {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
}

.canvas {
  position: relative;
  font-family: var(--oi-font-mono);
  font-size: var(--oi-font-size-code);
}

.row {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  white-space: pre;
  line-height: 20px;
}

.lineno {
  flex-shrink: 0;
  width: 72px;
  padding-right: var(--oi-space-3);
  text-align: right;
  color: var(--oi-fg-muted);
  opacity: 0.6;
  user-select: none;
}

.text {
  padding-right: var(--oi-space-8);
}

.trunc {
  color: var(--oi-fg-muted);
  font-style: normal;
}
</style>
