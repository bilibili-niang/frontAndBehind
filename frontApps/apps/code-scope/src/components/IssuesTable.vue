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
const size = ref(20)
const level = ref<'all' | 'confirmed' | 'suspect'>('all')
const keyword = ref('')
const dirOptions = ref<string[]>([])
const dir = ref('')

const TITLE: Record<string, string> = {
  'unreferenced-file': '未引用文件',
  'unreferenced-export': '未引用导出',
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
onMounted(() => void query())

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
    </div>

    <table class="d2__table">
      <thead>
        <tr>
          <th>对象</th>
          <th class="d2__col-level">档位</th>
          <th>理由</th>
          <th class="d2__col-refs">引用</th>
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
              {{ rec.level === 'confirmed' ? '确定零引用' : '疑似未使用' }}
            </span>
          </td>
          <td class="d2__reason">{{ rec.reason }}</td>
          <td>{{ rec.dynamicRefs.length }} 动态</td>
        </tr>
      </tbody>
    </table>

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

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm, 0.8125rem);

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
