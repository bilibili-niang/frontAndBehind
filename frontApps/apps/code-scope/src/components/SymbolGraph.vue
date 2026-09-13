<script setup lang="ts">
/**
 * C2 符�级引用图：文件双击下钻 → 符号展开视图（graph:symbols）；
 * 单符号聚焦 → 径向邻域（graph:neighborhood，方向/跳数可调）。面包屑三级回退。
 */
import { Graph } from '@antv/g6'
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ filePath: string; symbolId: string | null }>()
const emit = defineEmits<{
  (e: 'selectSymbol', symbol: { id: string; filePath: string; line: number }): void
  (e: 'back', level: 'file'): void
}>()

type Mode = 'file' | 'focus'
const mode = ref<Mode>('file')
const direction = ref<'refs' | 'refBy'>('refBy')
const depth = ref<1 | 2>(1)
const centerName = ref('')
const truncated = ref(false)
const empty = ref(false)
const container = ref<HTMLDivElement | null>(null)
let graph: Graph | null = null

const colorOf = (reachability: string): string =>
  reachability === 'unreachable' ? '#d4380d' : reachability === 'unreachable-but-dynamic-ref' ? '#d48806' : '#5b6b8c'

function destroyGraph(): void {
  graph?.destroy()
  graph = null
}

async function renderFileSymbols(): Promise<void> {
  if (!container.value || !window.codeScope) return
  const res = await window.codeScope.graph.symbols(props.filePath)
  empty.value = res.symbols.length === 0
  if (empty.value) {
    destroyGraph()
    return
  }
  graph = new Graph({
    container: container.value,
    autoResize: true,
    autoFit: 'view',
    data: {
      nodes: res.symbols.map((s) => ({
        id: s.id,
        data: { label: s.name, reachability: s.reachability, size: s.kind === 'class' ? 16 : s.kind === 'function' ? 12 : 8, exported: s.isExported, line: s.line, filePath: props.filePath },
      })),
      edges: [],
    },
    node: {
      style: (d: unknown) => {
        const data = (d as { data?: { label?: string; reachability?: string; size?: number } }).data ?? {}
        return { size: data.size ?? 8, fill: colorOf(data.reachability ?? ''), labelText: data.label ?? '', labelFontSize: 10, labelPlacement: 'bottom' as const }
      },
    },
    layout: { type: 'radial', unitRadius: 80, linkDistance: 80 },
    behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element', 'hover-activate'],
  })
  graph.on('node:click', (evt: unknown) => {
    const id = (evt as { target?: { id?: string } }).target?.id
    if (!id) return
    emit('selectSymbol', { id, filePath: props.filePath, line: 0 })
  })
  graph.on('node:dblclick', (evt: unknown) => {
    const id = (evt as { target?: { id?: string } }).target?.id
    if (!id) return
    // 双击符号 → 通知父级更新 symbolId → props watch 触发聚焦渲染（C2 §4.2）
    enterFocus(id)
  })
  await graph.render()
}

async function enterFocus(_id: string): Promise<void> {
  mode.value = 'focus'
  await renderFocus()
}

async function renderFocus(): Promise<void> {
  if (!container.value || !window.codeScope || !props.symbolId) return
  const res = await window.codeScope.graph.neighborhood({
    symbolId: props.symbolId,
    direction: direction.value,
    depth: depth.value,
  })
  truncated.value = res.truncated
  centerName.value = res.center?.name ?? ''
  empty.value = !res.center && res.nodes.length === 0
  if (empty.value) {
    destroyGraph()
    return
  }
  graph = new Graph({
    container: container.value,
    autoResize: true,
    autoFit: 'view',
    data: {
      nodes: [
        ...(res.center ? [{ id: res.center.id, data: { label: res.center.name, reachability: res.center.reachability, level: 0 } }] : []),
        ...res.nodes.map((n) => ({ id: n.id, data: { label: n.name, reachability: n.reachability, level: n.level } })),
      ],
      edges: res.edges.map((e) => ({ id: `${e.source}\u0000${e.target}`, source: e.source, target: e.target, data: { kind: e.kind } })),
    },
    node: {
      style: (d: unknown) => {
        const data = (d as { data?: { label?: string; reachability?: string; level?: number } }).data ?? {}
        return {
          size: (data.level ?? 0) === 0 ? 26 : (data.level ?? 0) === 1 ? 14 : 8,
          fill: colorOf(data.reachability ?? ''),
          labelText: data.label ?? '',
          labelFontSize: (data.level ?? 0) === 2 ? 8 : 10,
          labelOpacity: (data.level ?? 0) === 2 ? 0.7 : 1,
          labelPlacement: 'bottom' as const,
        }
      },
    },
    edge: {
      style: { stroke: '#8897b0', lineWidth: 1, endArrow: true },
    },
    layout: { type: 'radial', unitRadius: 100 },
    behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element', 'hover-activate'],
  })
  graph.on('node:click', (evt: unknown) => {
    const id = (evt as { target?: { id?: string } }).target?.id
    if (!id) return
    emit('selectSymbol', { id, filePath: props.filePath, line: 0 })
  })
  await graph.render()
}

async function rerender(): Promise<void> {
  destroyGraph()
  if (mode.value === 'file') await renderFileSymbols()
  else await renderFocus()
}

watch(() => [props.filePath, props.symbolId], rerender)
watch([direction, depth], () => {
  if (mode.value === 'focus') void renderFocus()
})

onBeforeUnmount(destroyGraph)

function backToFile(): void {
  mode.value = 'file'
  emit('back', 'file')
}
</script>

<template>
  <div class="sym-graph">
    <div class="sym-graph__breadcrumb">
      <button class="sym-graph__crumb" @click="backToFile">文件</button>
      <template v-if="mode === 'focus'">
        <span class="sym-graph__sep">/</span>
        <span class="sym-graph__crumb sym-graph__crumb--current">{{ centerName || '符号' }}</span>
      </template>
      <template v-else>
        <span class="sym-graph__sep">/</span>
        <span class="sym-graph__crumb sym-graph__crumb--current">符号</span>
      </template>
    </div>

    <div v-if="mode === 'focus'" class="sym-graph__toolbar">
      <div class="ws-seg">
        <button class="ws-seg__item" :class="{ 'ws-seg__item--active': direction === 'refBy' }" @click="direction = 'refBy'">
          被谁引用
        </button>
        <button class="ws-seg__item" :class="{ 'ws-seg__item--active': direction === 'refs' }" @click="direction = 'refs'">
          引用了谁
        </button>
      </div>
      <div class="ws-seg">
        <button class="ws-seg__item" :class="{ 'ws-seg__item--active': depth === 1 }" @click="depth = 1">1 跳</button>
        <button class="ws-seg__item" :class="{ 'ws-seg__item--active': depth === 2 }" @click="depth = 2">2 跳</button>
      </div>
    </div>

    <span v-if="truncated" class="sym-graph__trunc">邻域超 300 节点已截断</span>

    <div v-if="empty" class="sym-graph__empty">该文件无可探索符号</div>
    <div ref="container" class="sym-graph__canvas" />
  </div>
</template>

<style lang="scss" scoped>
.sym-graph {
  position: relative;
  height: 100%;

  &__breadcrumb {
    position: absolute;
    top: calc(var(--spacing) * 2);
    left: calc(var(--spacing) * 3);
    z-index: 10;
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 1);
  }

  &__crumb {
    padding: calc(var(--spacing) * 0.5) calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-100, transparent);
    color: inherit;
    cursor: pointer;

    &--current {
      font-weight: 600;
    }
  }

  &__sep {
    color: var(--color-text-tertiary);
  }

  &__toolbar {
    position: absolute;
    top: calc(var(--spacing) * 2);
    left: 50%;
    z-index: 10;
    display: flex;
    gap: calc(var(--spacing) * 2);
    transform: translateX(-50%);
  }

  &__trunc {
    position: absolute;
    top: calc(var(--spacing) * 2);
    right: calc(var(--spacing) * 3);
    z-index: 10;
    color: #d48806;
    font-size: 0.75rem;
  }

  &__empty {
    display: grid;
    position: absolute;
    inset: 0;
    place-content: center;
    color: var(--color-text-tertiary);
  }

  &__canvas {
    height: 100%;
  }
}

.ws-seg {
  display: flex;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  overflow: hidden;

  &__item {
    padding: calc(var(--spacing) * 0.5) calc(var(--spacing) * 2);
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &--active {
      background: var(--ice-color-primary, #4b5bd6);
      color: #fff;
    }
  }
}
</style>
