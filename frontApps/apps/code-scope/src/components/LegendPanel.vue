<script setup lang="ts">
/**
 * F9 图例面板（注册表驱动，文案铁律：禁止内联，必须引用注册表）。
 * 常驻可折叠，展示图节点/问题档位颜色语义与术语简释。
 */
import { ref } from 'vue'

interface LegendEntry {
  id: string
  label: string
  color: string
}

interface TermEntry {
  id: string
  term: string
  brief: string
}

const LEGEND: LegendEntry[] = [
  { id: 'reachable', label: '可达文件', color: '#5b6b8c' },
  { id: 'unreachable', label: '未引用（不可达）', color: '#d4380d' },
  { id: 'dynamic', label: '疑似（有动态引用）', color: '#d48806' },
  { id: 'cycle', label: '循环依赖边', color: '#cf1322' },
]

const TERMS: TermEntry[] = [
  { id: 'entry', term: '入口', brief: 'package.json main/bin 或惯例入口文件，可达性分析起点' },
  { id: 'reachability', term: '可达性', brief: '从入口出发沿静态引用边能到达即"可达"，反之判定未引用' },
  { id: 'dynamic-ref', term: '动态引用', brief: '变量 import() 等静态分析无法确定的引用，命中时降级为疑似' },
  { id: 'cycle', term: '循环依赖', brief: '文件互相引用成环，建议从被引用最多的文件先解环' },
  { id: 'clone', term: '重复代码', brief: '跨文件 ≥8 行高度相似（相似度 ≥85%）的代码块对' },
  { id: 'dep-health', term: '依赖健康', brief: 'package.json 声明与实际引用的差异：未使用 / 缺失' },
  { id: 'whitelist', term: '白名单', brief: '加入白名单的问题默认隐藏，可在「全部」中查看' },
]

const collapsed = ref(false)
</script>

<template>
  <div class="legend">
    <button class="legend__toggle" @click="collapsed = !collapsed">
      {{ collapsed ? '图例 ▸' : '图例 ▾' }}
    </button>
    <div v-if="!collapsed" class="legend__body">
      <div class="legend__section">
        <span v-for="item in LEGEND" :key="item.id" class="legend__item">
          <em class="legend__swatch" :style="{ background: item.color }" />
          {{ item.label }}
        </span>
      </div>
      <dl class="legend__terms">
        <div v-for="term in TERMS" :key="term.id" class="legend__term">
          <dt>{{ term.term }}</dt>
          <dd>{{ term.brief }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.legend {
  &__toggle {
    padding: calc(var(--spacing) * 0.5) calc(var(--spacing) * 2);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.8125rem);
    cursor: pointer;

    &:hover {
      color: var(--ice-color-primary, #4b5bd6);
    }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: calc(var(--spacing) * 2);
    padding: calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
  }

  &__section {
    display: flex;
    flex-wrap: wrap;
    gap: calc(var(--spacing) * 3);
  }

  &__item {
    display: inline-flex;
    align-items: center;
    gap: calc(var(--spacing) * 1);
    font-size: var(--text-sm, 0.8125rem);
    color: var(--color-text-secondary);
  }

  &__swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px;
  }

  &__terms {
    display: flex;
    flex-direction: column;
    gap: calc(var(--spacing) * 1);
    margin: 0;
  }

  &__term {
    display: flex;
    gap: calc(var(--spacing) * 2);

    dt {
      flex-shrink: 0;
      font-weight: 600;
      font-size: var(--text-sm, 0.8125rem);
    }

    dd {
      margin: 0;
      color: var(--color-text-tertiary);
      font-size: var(--text-sm, 0.8125rem);
    }
  }
}
</style>
