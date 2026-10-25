<script setup lang="ts">
// CSV 表格化（产品需求 §3.3 v1.5：虚拟滚动/排序/筛选）
// 加载策略：行流读完或 MAX_ROWS 截断（超限黄条明示）；全量在内存后排序/筛选可用
import { computed, onBeforeUnmount, onMounted, ref , watch } from 'vue'
import type { Tab } from '@/stores/tabs'
import { advanceIndex, readLines } from '@/services/bridge'
import { CsvAssembler, buildTable } from './parseCsv'

const props = defineProps<{ tab: Tab }>()

const ROW_HEIGHT = 24
const MAX_ROWS = 100_000

const rows = ref<string[][]>([])
const header = ref<string[]>([])
const truncated = ref(false)
const loading = ref(true)
const loadError = ref<string | null>(null)
const rowCount = ref(0)

const sortCol = ref(-1)
const sortDir = ref<'asc' | 'desc'>('asc')
const filterText = ref('')

const container = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const clientH = ref(600)

const viewRows = computed<string[][]>(() => {
  let data = rows.value
  if (filterText.value) {
    const q = filterText.value.toLowerCase()
    data = data.filter((r) => r.some((c) => c.toLowerCase().includes(q)))
  }
  if (sortCol.value >= 0 && sortCol.value < header.value.length) {
    const col = sortCol.value
    const dir = sortDir.value === 'asc' ? 1 : -1
    data = [...data].sort((a, b) => {
      const x = a[col] ?? ''
      const y = b[col] ?? ''
      const nx = Number(x)
      const ny = Number(y)
      const cmp =
        Number.isFinite(nx) && Number.isFinite(ny) && x !== '' && y !== ''
          ? nx - ny
          : x.localeCompare(y, 'zh-CN')
      return cmp * dir
    })
  }
  return data
})

const totalRows = computed(() => viewRows.value.length)
const firstVisible = computed(() => Math.floor(scrollTop.value / ROW_HEIGHT))
const visibleCount = computed(() => Math.ceil(clientH.value / ROW_HEIGHT) + 1)
const rowRange = computed(() => {
  const from = Math.max(0, firstVisible.value)
  const to = Math.min(totalRows.value, firstVisible.value + visibleCount.value)
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)
})

function cycleSort(col: number): void {
  if (sortCol.value !== col) {
    sortCol.value = col
    sortDir.value = 'asc'
  } else if (sortDir.value === 'asc') {
    sortDir.value = 'desc'
  } else {
    sortCol.value = -1
  }
}

async function load(): Promise<void> {
  loadError.value = null
  if (!props.tab.sessionId) {
    loadError.value = props.tab.error ?? '会话未建立'
    loading.value = false
    return
  }
  const assembler = new CsvAssembler()
  const logical: string[] = []
  let cursor = 0
  try {
    // 行索引就绪前 readLines 空窗：等索引推进（CSV 需要顺序全量）
    for (;;) {
      const batch = await readLines(props.tab.sessionId, cursor, 2000)
      if (batch.length === 0) {
        const st = await advanceIndex(props.tab.sessionId)
        if (st.done) break
        await new Promise((r) => window.setTimeout(r, 60))
        continue
      }
      for (const line of batch) {
        const logicalLine = assembler.feed(line.text)
        if (logicalLine !== null) logical.push(logicalLine)
      }
      cursor += batch.length
      if (logical.length > MAX_ROWS + 1) {
        truncated.value = true
        break
      }
    }
    const tail = assembler.flush()
    if (tail !== null) logical.push(tail)
  } catch (e: unknown) {
    loadError.value = e instanceof Error ? e.message : String(e)
    loading.value = false
    return
  }
  const table = buildTable(logical.slice(0, MAX_ROWS + 1))
  header.value = table.header
  rows.value = table.rows
  rowCount.value = table.rows.length
  loading.value = false
}

function onScroll(): void {
  if (!container.value) return
  scrollTop.value = container.value.scrollTop
  clientH.value = container.value.clientHeight
}

onMounted(() => void load())

// sessionId 异步回填后重跑（TextView 同款竞态修复）
watch(
  () => props.tab.sessionId,
  (v, old) => {
    if (v && !old) void load()
  },
)
</script>

<template>
  <div class="csv-view">
    <div class="toolbar">
      <input
        v-model="filterText"
        class="filter-input"
        type="text"
        placeholder="筛选单元格（包含匹配）…"
      />
      <span class="stats">
        {{ loading ? '加载中…' : `${rowCount.toLocaleString()} 行 · ${header.length} 列` }}
      </span>
    </div>
    <p v-if="truncated" class="banner">
      文件过大：已截断至前 {{ MAX_ROWS.toLocaleString() }} 行渲染，排序与筛选仅作用于已载入部分
    </p>
    <p v-if="loadError" class="banner error">{{ loadError }}</p>
    <div ref="container" class="grid" @scroll.passive="onScroll">
      <div class="canvas" :style="{ height: `${totalRows * ROW_HEIGHT + ROW_HEIGHT}px` }">
        <div class="row head" :style="{ top: 0, height: `${ROW_HEIGHT}px` }">
          <span
            v-for="(h, i) in header"
            :key="i"
            class="cell head-cell"
            @click="cycleSort(i)"
            :title="`${h}（点击排序）`"
          >
            {{ h || `列${i + 1}` }}
            <i v-if="sortCol === i" class="sort-mark">{{ sortDir === 'asc' ? '↑' : '↓' }}</i>
          </span>
        </div>
        <div
          v-for="ri in rowRange"
          :key="ri"
          class="row"
          :style="{ top: `${(ri + 1) * ROW_HEIGHT}px`, height: `${ROW_HEIGHT}px` }"
        >
          <span
            v-for="(c, ci) in viewRows[ri]"
            :key="ci"
            class="cell"
            :title="c"
          >{{ c }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.csv-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.toolbar {
  flex-shrink: 0;
  display: flex;
  gap: var(--oi-space-3, 12px);
  align-items: center;
  padding: var(--oi-space-2, 8px) var(--oi-space-4, 16px);
  border-bottom: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
}

.filter-input {
  flex: 1;
  max-width: 320px;
  padding: 4px 10px;
  border: 1px solid var(--oi-border);
  border-radius: 6px;
  background: var(--oi-bg);
  color: var(--oi-text);
  font-size: 13px;
  outline: none;

  &:focus {
    border-color: var(--oi-accent);
  }
}

.stats {
  flex-shrink: 0;
  color: var(--oi-fg-muted);
  font-size: 12px;
  white-space: nowrap;
}

.banner {
  flex-shrink: 0;
  margin: 0;
  padding: 4px var(--oi-space-4, 16px);
  background: color-mix(in srgb, #f5a623 14%, transparent);
  color: #f5a623;
  font-size: 12px;

  &.error {
    background: color-mix(in srgb, #e5484d 14%, transparent);
    color: #e5484d;
  }
}

.grid {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
}

.canvas {
  position: relative;
  font-family: var(--oi-font-mono);
  font-size: 12px;
  min-width: max-content;
}

.row {
  position: absolute;
  left: 0;
  display: flex;
  white-space: nowrap;
  line-height: 24px;
  border-bottom: 1px solid color-mix(in srgb, var(--oi-border) 50%, transparent);
}

.head {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--oi-bg-raised);
  font-weight: 600;
}

.head-cell {
  cursor: pointer;
  user-select: none;

  &:hover {
    color: var(--oi-accent);
  }
}

.cell {
  flex-shrink: 0;
  width: 160px;
  padding: 0 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  border-right: 1px solid color-mix(in srgb, var(--oi-border) 40%, transparent);
}

.sort-mark {
  font-style: normal;
  color: var(--oi-accent);
}
</style>
