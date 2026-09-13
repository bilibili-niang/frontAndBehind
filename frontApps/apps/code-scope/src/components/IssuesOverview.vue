<script setup lang="ts">
/**
 * D1 问题总览卡片（类型注册表驱动，双色计数；点击进 D2 明细）。
 */
import { onMounted, ref } from 'vue'

const emit = defineEmits<{ (e: 'open', type: string): void }>()

const CATEGORY_META: Record<string, { name: string; desc: string }> = {
  'unreferenced-file': { name: '未引用文件', desc: '入口可达性分析判定不可达的文件' },
  'unreferenced-export': { name: '未引用导出', desc: '导出后全项目零引用的符号' },
  'cycle': { name: '循环依赖', desc: '互相引用形成的环，建议按破环点解环' },
  'clone-pair': { name: '重复代码', desc: '跨文件高度相似的代码块对' },
  'unused-dep': { name: '未使用依赖', desc: 'package.json 声明但全项目零引用' },
  'missing-dep': { name: '缺失依赖', desc: '代码引用但 package.json 未声明' },
}

const summary = ref<IssuesSummaryPayload | null>(null)

onMounted(async () => {
  summary.value = (await window.codeScope?.issues.summary()) ?? null
})

async function refresh(): Promise<void> {
  summary.value = (await window.codeScope?.issues.summary()) ?? null
}
defineExpose({ refresh })

function open(type: string): void {
  emit('open', type)
}
</script>

<template>
  <div class="d1">
    <p v-if="summary" class="d1__summary">
      共发现
      <strong>{{ summary.categories.reduce((n, c) => n + c.total, 0) }}</strong>
      个问题：确定
      {{ summary.categories.reduce((n, c) => n + c.confirmed, 0) }}
      · 疑似
      {{ summary.categories.reduce((n, c) => n + c.suspect, 0) }}
      （基于索引 v{{ summary.indexVersion }}）
    </p>

    <div class="d1__grid">
      <button
        v-for="cat in summary?.categories ?? []"
        :key="cat.type"
        class="d1__card"
        :class="{ 'd1__card--empty': cat.total === 0 }"
        @click="open(cat.type)"
      >
        <span class="d1__name">{{ CATEGORY_META[cat.type]?.name ?? cat.type }}</span>
        <span class="d1__count">
          <em class="d1__confirmed">{{ cat.confirmed }}</em>
          <template v-if="cat.suspect > 0"> + <em class="d1__suspect">{{ cat.suspect }}</em></template>
        </span>
        <span class="d1__desc">{{ CATEGORY_META[cat.type]?.desc }}</span>
      </button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.d1 {
  &__summary {
    margin: 0 0 calc(var(--spacing) * 4);
    color: var(--color-text-secondary);
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: calc(var(--spacing) * 4);
    max-width: 720px;
  }

  &__card {
    display: grid;
    gap: calc(var(--spacing) * 1);
    padding: calc(var(--spacing) * 4);
    text-align: left;
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-100, transparent);
    color: inherit;
    cursor: pointer;
    transition: transform 0.2s, box-shadow 0.2s;

    &:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgb(0 0 0 / 12%);
    }

    &--empty {
      opacity: 0.6;
    }
  }

  &__name {
    font-weight: 600;
  }

  &__count {
    font-size: 2rem;

    em {
      font-style: normal;

      &.d1__confirmed {
        color: var(--ice-color-danger, #d4380d);
      }

      &.d1__suspect {
        color: var(--ice-color-warning, #d48806);
      }
    }
  }

  &__desc {
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.8125rem);
  }
}
</style>
