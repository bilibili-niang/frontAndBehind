<script setup lang="ts">
/**
 * C1 文件级依赖图（G6 v5 力导向）+ C4 未引用着色。
 * 节点 = 文件（不可达→error 色 / 动态疑似→warning 色 / 可达→默认色）；
 * 边 = 引用（权重合并）。工具条：放大/缩小/适配。
 * C2 下钻：双击文件节点 emit drill 文件路径，父级切符号图。
 */
import { Graph } from '@antv/g6'
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ (e: 'drillSymbol', filePath: string): void }>()

const container = ref<HTMLDivElement | null>(null)
let graph: Graph | null = null

onMounted(async () => {
  if (!container.value || !window.codeScope) return
  const graphData = (await window.codeScope.graph.query()) as {
    nodes: { id: string; label: string; dir: string; reachability: string }[]
    edges: { source: string; target: string; weight: number }[]
  }
  // C4 着色：不可达=error / 动态疑似=warning / 可达=默认（颜色在数据侧预算，规避 NodeData.data 联合类型）
  const colorOf = (reachability: string): string =>
    reachability === 'unreachable'
      ? '#d4380d'
      : reachability === 'unreachable-but-dynamic-ref'
        ? '#d48806'
        : '#5b6b8c'

  graph = new Graph({
    container: container.value,
    autoResize: true,
    data: {
      nodes: graphData.nodes.map((n) => ({
        id: n.id,
        data: { label: n.label, reachability: n.reachability },
      })),
      edges: graphData.edges.map((e) => ({ id: `${e.source}\u0000${e.target}`, source: e.source, target: e.target, data: { weight: e.weight } })),
    },
    node: {
      style: (d: unknown) => {
        const data = (d as { data?: { label?: string; reachability?: string } }).data ?? {}
        return {
          size: 18,
          fill: colorOf(data.reachability ?? ''),
          labelText: data.label ?? '',
          labelFontSize: 9,
          labelPlacement: 'bottom' as const,
        }
      },
    },
    edge: {
      style: (d: unknown) => {
        const data = (d as { data?: { weight?: number } }).data ?? {}
        return {
          stroke: '#8897b0',
          lineWidth: Math.min(3, 0.6 + (data.weight ?? 0) * 0.4),
          endArrow: true,
        }
      },
    },
    layout: {
      type: 'force',
      linkDistance: 90,
      nodeStrength: -300,
      preventOverlap: true,
    },
    behaviors: ['zoom-canvas', 'drag-canvas', 'drag-element', 'hover-activate'],
    autoFit: 'view',
  })
  // C2 下钻入口：双击文件节点切符号图（C1 §4.2）
  graph.on('node:dblclick', (evt: unknown) => {
    const id = (evt as { target?: { id?: string } }).target?.id
    if (!id) return
    emit('drillSymbol', id)
  })

  await graph.render()
})

onBeforeUnmount(() => {
  graph?.destroy()
  graph = null
})

async function fitView(): Promise<void> {
  await graph?.fitView()
}
async function zoomIn(): Promise<void> {
  await graph?.zoomBy(1.25)
}
async function zoomOut(): Promise<void> {
  await graph?.zoomBy(0.8)
}
</script>

<template>
  <div class="dep-graph">
    <div ref="container" class="dep-graph__canvas" />
    <div class="dep-graph__toolbar">
      <button title="放大" @click="zoomIn">＋</button>
      <button title="缩小" @click="zoomOut">－</button>
      <button title="适配画布" @click="fitView">⤢</button>
    </div>
    <div class="dep-graph__legend">
      <span><i style="background: #d4380d" /> 确定零引用</span>
      <span><i style="background: #d48806" /> 疑似未使用</span>
      <span><i style="background: #5b6b8c" /> 正常引用</span>
      <span class="dep-graph__hint">双击文件节点下钻符号图</span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.dep-graph {
  position: relative;
  height: 100%;

  &__canvas {
    height: 100%;
  }

  &__toolbar {
    position: absolute;
    top: calc(var(--spacing) * 3);
    right: calc(var(--spacing) * 3);
    display: grid;
    gap: calc(var(--spacing) * 1);

    button {
      width: 32px;
      height: 32px;
      border: 1px solid var(--color-border-base);
      border-radius: var(--radius-sm);
      background: var(--ice-color-bg-100, transparent);
      color: inherit;
      cursor: pointer;
    }
  }

  &__legend {
    position: absolute;
    right: calc(var(--spacing) * 3);
    bottom: calc(var(--spacing) * 3);
    display: grid;
    gap: calc(var(--spacing) * 1);
    padding: calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-100, rgb(0 0 0 / 40%));
    font-size: 0.75rem;

    span {
      display: flex;
      align-items: center;
      gap: calc(var(--spacing) * 1);
    }

    i {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 2px;
    }
  }

  &__hint {
    margin-top: calc(var(--spacing) * 1);
    color: var(--color-text-tertiary);
  }
}
</style>
