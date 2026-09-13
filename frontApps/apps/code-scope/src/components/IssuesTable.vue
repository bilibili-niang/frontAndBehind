<script setup lang="ts">
/**
 * D2 明细清单（通用表格骨架首个消费者：未引用文件/未引用导出）。
 * 筛选（档位/关键词）+ 分页；行点击 → 右栏详情（父级联动）。
 */
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{ type: string; projectRoot: string }>()
const emit = defineEmits<{ (e: 'select', issue: IssueItemPayload): void; (e: 'back'): void }>()

const records = ref<IssueItemPayload[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(50)
const level = ref<'all' | 'confirmed' | 'suspect'>('all')
const keyword = ref('')
const dirOptions = ref<string[]>([])
const dir = ref('')

const TITLE: Record<string, string> = {
  'unreferenced-file': '未引用文件',
  'unreferenced-export': '未引用导出',
  'cycle': '循环依赖',
  'clone-pair': '重复代码',
  'unused-dep': '未使用依赖',
  'missing-dep': '缺失依赖',
}

/** D4 治理状态（issueMarks 按项目持久化） */
const governance = ref<Record<string, GovernanceRecordPayload>>({})
/** 全部视图：包含白名单/误报（默认隐藏） */
const showGoverned = ref(false)

async function loadGovernance(): Promise<void> {
  if (!props.projectRoot || !window.codeScope) return
  const res = await window.codeScope.governance.query({ projectPath: props.projectRoot })
  governance.value = res.records ?? {}
}

const markOf = (id: string): string => governance.value[id]?.status ?? 'unprocessed'

async function setMark(id: string, status: 'whitelisted' | 'false-positive' | 'confirmed-issue' | 'unprocessed'): Promise<void> {
  const bridge = window.codeScope
  if (!bridge) return
  if (status === 'unprocessed') {
    // 撤销标记 = 写回 unprocessed 状态（保留其余标记，不做全清）
    const records: Record<string, { status: string; updatedAt: number }> = {
      [id]: { status: 'unprocessed', updatedAt: Date.now() },
    }
    await bridge.governance.set({ projectPath: props.projectRoot, records })
    governance.value = { ...governance.value, [id]: { status: 'unprocessed', updatedAt: Date.now() } }
  } else {
    const records: Record<string, { status: string; updatedAt: number }> = {
      [id]: { status, updatedAt: Date.now() },
    }
    await bridge.governance.set({ projectPath: props.projectRoot, records })
    governance.value = { ...governance.value, [id]: { status, updatedAt: Date.now() } }
  }
  // 白名单/误报后主进程默认隐藏该条目 → 重查刷新
  void query()
}

async function query(): Promise<void> {
  const bridge = window.codeScope
  if (!bridge) return
  const res = await bridge.issues.query({
    type: props.type,
    level: level.value === 'all' ? undefined : level.value,
    keyword: keyword.value || undefined,
    page: page.value,
    size: size.value,
    includeGoverned: showGoverned.value,
  })
  records.value = res.records
  total.value = res.total
  dirOptions.value = res.dirOptions
}

let kwTimer: ReturnType<typeof setTimeout> | null = null
watch(keyword, () => {
  if (kwTimer) clearTimeout(kwTimer)
  kwTimer = setTimeout(() => {
    page.value = 1
    void query()
  }, 300)
})
watch([level, dir], () => {
  page.value = 1
  void query()
})
watch(page, () => void query())
onMounted(() => {
  void query()
  void loadGovernance()
})

function select(issue: IssueItemPayload): void {
  emit('select', issue)
}

const totalPages = () => Math.max(1, Math.ceil(total.value / size.value))
</script>

<template>
  <div class="d2">
    <div class="d2__head">
      <button class="d2__back" @click="emit('back')">← 总览</button>
      <h4 class="d2__title">{{ TITLE[type] ?? type }} · {{ total }}</h4>
    </div>

    <div class="d2__filters">
      <div class="d2__seg">
        <button :class="{ active: level === 'all' }" @click="level = 'all'">全部</button>
        <button :class="{ active: level === 'confirmed' }" @click="level = 'confirmed'">确定</button>
        <button :class="{ active: level === 'suspect' }" @click="level = 'suspect'">疑似</button>
      </div>
      <input v-model="keyword" class="d2__kw" placeholder="搜索名称 / 路径" />
      <label class="d2__governed-toggle" title="白名单/误报条目默认隐藏">
        <input v-model="showGoverned" type="checkbox" @change="page = 1; query()" />
        显示已治理
      </label>
    </div>

    <table class="d2__table">
      <thead>
        <tr>
          <th>对象</th>
          <th class="d2__col-level">档位</th>
          <th>理由</th>
          <th class="d2__col-mark">治理</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="rec in records" :key="rec.id" @click="select(rec)">
          <td class="d2__name">
            {{ rec.name }}
            <span class="d2__path">{{ rec.filePath }}</span>
          </td>
          <td>
            <span class="d2__tag" :class="`d2__tag--${rec.level}`">
              {{ rec.level === 'confirmed' ? '确定' : '疑似' }}
            </span>
          </td>
          <td class="d2__reason">{{ rec.reason }}</td>
          <td @click.stop>
            <div class="d2__marks">
              <button
                class="d2__mark"
                :class="{ 'd2__mark--active': markOf(rec.id) === 'whitelisted' }"
                title="加入白名单（默认隐藏，全部视图可见）"
                @click="setMark(rec.id, markOf(rec.id) === 'whitelisted' ? 'unprocessed' : 'whitelisted')"
              >
                白名单
              </button>
              <button
                class="d2__mark"
                :class="{ 'd2__mark--active': markOf(rec.id) === 'false-positive' }"
                title="标记误报"
                @click="setMark(rec.id, markOf(rec.id) === 'false-positive' ? 'unprocessed' : 'false-positive')"
              >
                误报
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="records.length === 0" class="d2__empty">没有符合条件的条目——调整筛选或重新扫描</p>

    <div class="d2__pager">
      <button :disabled="page <= 1" @click="page -= 1">上一页</button>
      <span>{{ page }} / {{ totalPages() }}</span>
      <button :disabled="page >= totalPages()" @click="page += 1">下一页</button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.d2 {
  display: flex;
  flex-direction: column;
  height: 100%;

  &__head {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 3);
  }

  &__back {
    border: 0;
    background: transparent;
    color: var(--ice-color-primary, #4b5bd6);
    cursor: pointer;
  }

  &__title {
    margin: 0;
  }

  &__filters {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 3);
    margin: calc(var(--spacing) * 3) 0;
  }

  &__seg {
    display: inline-flex;
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    overflow: hidden;

    button {
      padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
      border: 0;
      background: transparent;
      color: inherit;
      cursor: pointer;

      &.active {
        background: var(--ice-color-primary, #4b5bd6);
        color: #fff;
      }
    }
  }

  &__kw {
    flex: 0 1 260px;
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
  }

  &__governed-toggle {
    display: inline-flex;
    align-items: center;
    gap: calc(var(--spacing) * 1);
    color: var(--color-text-secondary);
    font-size: var(--text-sm, 0.8125rem);
    cursor: pointer;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm, 0.8125rem);
    display: block; // D2 大清单滚动承载（50 行/页 + 表格区滚动，防整页卡）
    overflow-y: auto;
    max-height: calc(100% - 120px);

    thead,
    tbody {
      display: table;
      width: 100%;
    }

    th,
    td {
      padding: calc(var(--spacing) * 2);
      border-bottom: 1px solid var(--color-border-base);
      text-align: left;
    }

    tbody tr {
      cursor: pointer;

      &:hover {
        background: var(--ice-color-bg-200, rgb(255 255 255 / 4%));
      }
    }
  }

  &__col-level,
  &__col-refs {
    width: 110px;
  }

  &__col-mark {
    width: 150px;
  }

  &__empty {
    padding: calc(var(--spacing) * 6) 0;
    color: var(--color-text-tertiary);
    text-align: center;
  }

  &__marks {
    display: flex;
    gap: calc(var(--spacing) * 1);
  }

  &__mark {
    padding: 0 calc(var(--spacing) * 1);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 0.75rem;
    cursor: pointer;

    &--active {
      border-color: var(--ice-color-primary, #4b5bd6);
      color: var(--ice-color-primary, #4b5bd6);
    }
  }

  &__name {
    display: grid;
    gap: 2px;
  }

  &__path {
    color: var(--color-text-tertiary);
    font-size: 0.75rem;
  }

  &__tag {
    padding: 0 calc(var(--spacing) * 2);
    border-radius: var(--radius-sm);
    font-size: 0.75rem;

    &--confirmed {
      color: var(--ice-color-danger, #d4380d);
      border: 1px solid currentcolor;
    }

    &--suspect {
      color: var(--ice-color-warning, #d48806);
      border: 1px solid currentcolor;
    }
  }

  &__reason {
    color: var(--color-text-secondary);
  }

  &__pager {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: calc(var(--spacing) * 3);
    margin-top: auto;
    padding: calc(var(--spacing) * 2) 0;

    button {
      border: 1px solid var(--color-border-base);
      border-radius: var(--radius-sm);
      background: transparent;
      color: inherit;
      cursor: pointer;

      &:disabled {
        opacity: 0.4;
        cursor: default;
      }
    }
  }
}
</style>
