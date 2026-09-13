<script setup lang="ts">
/**
 * D3 代码查看器（右栏）：shiki 语法高亮 + 行号 + 定义行高亮 + 引用位置列表。
 * shiki 按需 load（首行触发动态 import，失败回退纯文本）。
 */
import { createHighlighterCoreSync } from 'shiki/core'
import { createOnigurumaEngine } from 'shiki/engine/oniguruma'
import { computed, ref, watch } from 'vue'

const props = defineProps<{ issue: IssueItemPayload | null; projectRoot: string }>()

const content = ref('')
const lineCount = ref(0)
const refs = ref<{ from: string; to: string; kind: string; fromFile: string }[]>([])
const error = ref('')

watch(
  () => [props.issue?.id, props.projectRoot],
  async () => {
    const bridge = window.codeScope
    if (!bridge || !props.issue) return
    try {
      const res = await bridge.file.read({ projectRoot: props.projectRoot, filePath: props.issue.filePath })
      content.value = res.content
      lineCount.value = res.lines
      error.value = ''
    } catch (e) {
      content.value = ''
      error.value = String(e)
    }
    const refsRes = await bridge.refs.query(props.issue.id)
    refs.value = refsRes.records
  },
  { immediate: true },
)

const lines = computed(() => content.value.split('\n'))

/** shiki 高亮 HTML（失败/超时回退 null → 纯文本行渲染） */
const highlighted = ref<string | null>(null)

/** shiki 按需引擎（仅 typescript/tsx/javascript/vue 四语言 + 单主题，异步初始化） */
let highlighter: ReturnType<typeof createHighlighterCoreSync> | null = null
let highlighterReady: Promise<boolean> | null = null

async function ensureHighlighter(): Promise<boolean> {
  if (highlighter) return true
  if (!highlighterReady) {
    highlighterReady = (async () => {
      try {
        const [typescript, javascript, vue, theme, engine] = await Promise.all([
          import('shiki/langs/typescript.mjs'),
          import('shiki/langs/javascript.mjs'),
          import('shiki/langs/vue.mjs'),
          import('shiki/themes/github-dark-default.mjs'),
          createOnigurumaEngine(import('shiki/wasm')),
        ])
        highlighter = createHighlighterCoreSync({
          langs: [typescript.default, javascript.default, vue.default],
          themes: [theme.default],
          engine,
        })
        return true
      } catch {
        return false
      }
    })()
  }
  return highlighterReady
}

async function renderHighlight(): Promise<void> {
  highlighted.value = null
  if (!content.value) return
  const ext = props.issue?.filePath.split('.').pop() ?? 'ts'
  const lang = ({ ts: 'typescript', tsx: 'tsx', js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', vue: 'vue' })[ext]
  if (!lang) return
  const ok = await ensureHighlighter()
  if (!ok || !highlighter) return
  try {
    highlighted.value = highlighter.codeToHtml(content.value, { lang, theme: 'github-dark-default' })
  } catch {
    highlighted.value = null
  }
}

watch(content, () => void renderHighlight())

function lineClass(line: number): string {
  if (props.issue && line === props.issue.position?.line) return 'is-target'
  return ''
}
</script>

<template>
  <aside class="d3">
    <template v-if="issue">
      <p class="d3__path" :title="issue.filePath">{{ issue.filePath }}</p>
      <p class="d3__name">
        <span v-if="issue.kind !== 'file'" class="d3__tag" :class="`d3__tag--${issue.level}`">
          {{ issue.level === 'confirmed' ? '确定' : '疑似' }}
        </span>
        <span v-else class="d3__tag d3__tag--file">文件</span>
        {{ issue.name }}
      </p>
      <p v-if="issue.reason && issue.kind !== 'file'" class="d3__reason">{{ issue.reason }}</p>

      <div class="d3__code" :class="{ 'd3__code--hl': highlighted }">
        <!-- shiki 高亮路径 -->
        <div v-if="highlighted" class="d3__hl" v-html="highlighted" />
        <!-- 回退：纯文本行 -->
        <template v-else>
          <div v-for="(line, i) in lines" :key="i" class="d3__line" :class="lineClass(i + 1)">
            <span class="d3__no">{{ i + 1 }}</span>
            <code>{{ line }}</code>
          </div>
        </template>
      </div>

      <section class="d3__refs">
        <p class="d3__refs-title">引用位置（{{ refs.length }}）</p>
        <p v-if="refs.length === 0" class="d3__none">没有找到任何引用位置——与「确定零引用」结论一致</p>
        <ul>
          <li v-for="(r, i) in refs" :key="i">
            <span class="d3__ref-kind">{{ r.kind }}</span>
            {{ r.fromFile }}
          </li>
        </ul>
      </section>

      <p v-if="error" class="d3__error">{{ error }}</p>
    </template>
    <p v-else class="d3__empty">点击清单或图中的对象查看详情</p>
  </aside>
</template>

<style lang="scss" scoped>
.d3 {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;

  &__path {
    margin: 0 0 calc(var(--spacing) * 1);
    color: var(--color-text-tertiary);
    font-size: 0.75rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__name {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 2);
    margin: 0 0 calc(var(--spacing) * 2);
    font-weight: 600;
  }

  &__tag {
    padding: 0 calc(var(--spacing) * 2);
    border: 1px solid currentcolor;
    border-radius: var(--radius-sm);
    font-size: 0.75rem;
    font-weight: 400;

    &--confirmed {
      color: var(--ice-color-danger, #d4380d);
    }

    &--suspect {
      color: var(--ice-color-warning, #d48806);
    }

    &--file {
      color: var(--ice-color-primary, #4b5bd6);
    }
  }

  &__reason {
    margin: 0 0 calc(var(--spacing) * 2);
    color: var(--color-text-secondary);
    font-size: var(--text-sm, 0.8125rem);
  }

  &__code {
    max-height: 40vh;
    overflow: auto;
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    font-family: 'JetBrains Mono', Cascadia Code, Consolas, monospace;
    font-size: 0.75rem;
    line-height: 1.6;
  }

  &__line {
    display: flex;

    &.is-target {
      background: rgb(75 91 214 / 20%);
    }

    .d3__no {
      flex: 0 0 48px;
      padding-right: calc(var(--spacing) * 1);
      color: var(--color-text-tertiary);
      text-align: right;
      user-select: none;
    }

    code {
      white-space: pre;
    }
  }

  // shiki 高亮路径（github-dark-default 主题内嵌行内色）
  &__hl {
    font-size: 0.75rem;
    line-height: 1.6;

    :deep(pre) {
      margin: 0;
      padding: calc(var(--spacing) * 2);
      overflow-x: auto;
      font-family: 'JetBrains Mono', Cascadia Code, Consolas, monospace;
    }

    :deep(code) {
      counter-reset: line;
    }

    :deep(.line) {
      display: inline-block;
      width: 100%;
      border-left: 2px solid transparent;

      &::before {
        counter-increment: line;
        content: counter(line);
        display: inline-block;
        width: 3em;
        margin-right: calc(var(--spacing) * 2);
        color: var(--color-text-tertiary, #6e7681);
        text-align: right;
        user-select: none;
      }
    }
  }

  &__refs {
    margin-top: calc(var(--spacing) * 3);

    &-title {
      margin: 0 0 calc(var(--spacing) * 1);
      font-weight: 600;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      padding: calc(var(--spacing) * 1) 0;
      border-bottom: 1px dashed var(--color-border-base);
      font-size: var(--text-sm, 0.8125rem);
    }
  }

  &__ref-kind {
    margin-right: calc(var(--spacing) * 1);
    color: var(--ice-color-primary, #4b5bd6);
  }

  &__none,
  &__empty {
    color: var(--color-text-tertiary);
  }

  &__error {
    color: var(--ice-color-danger, #d4380d);
  }
}
</style>
