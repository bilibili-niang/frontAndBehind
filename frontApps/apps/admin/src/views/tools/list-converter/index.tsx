import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Input, Select } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { DEFAULT_LIST_OPTIONS, transformList, type ListTransformOptions } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '列表格式转换',
  description: '批量处理文本行：去空白、去重、排序、大小写、前后缀包裹与分隔符替换。',
  keywords: ['列表', '去重', '排序', '文本行', '批量处理'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const SORT_OPTIONS = [
  { label: '不排序', value: 'none' },
  { label: '字典升序', value: 'asc' },
  { label: '字典降序', value: 'desc' },
  { label: '长度升序', value: 'length-asc' },
  { label: '长度降序', value: 'length-desc' }
]

const CASE_OPTIONS = [
  { label: '保持原样', value: 'none' },
  { label: '转小写', value: 'lower' },
  { label: '转大写', value: 'upper' }
]

const SEPARATOR_OPTIONS = [
  { label: '换行', value: '\n' },
  { label: '逗号', value: ',' },
  { label: '空格', value: ' ' },
  { label: '竖线 |', value: '|' }
]

/** 列表格式转换（W2），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsListConverter',
  setup() {
    const input = ref('banana\napple\n cherry\napple\n')
    const options = ref<ListTransformOptions>({ ...DEFAULT_LIST_OPTIONS })

    const output = computed(() => {
      if (!input.value.trim()) return ''
      return transformList(input.value, options.value)
    })

    return () => (
      <ToolPageShell title="列表格式转换" description="按行处理列表：清洗、去重、排序、包裹与分隔符。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Checkbox
              checked={options.value.trim}
              onChange={(e: { target: { checked: boolean } }) => (options.value = { ...options.value, trim: e.target.checked })}
            >
              去首尾空白
            </Checkbox>
            <Checkbox
              checked={options.value.removeEmpty}
              onChange={(e: { target: { checked: boolean } }) => (options.value = { ...options.value, removeEmpty: e.target.checked })}
            >
              去空行
            </Checkbox>
            <Checkbox
              checked={options.value.dedupe}
              onChange={(e: { target: { checked: boolean } }) => (options.value = { ...options.value, dedupe: e.target.checked })}
            >
              去重
            </Checkbox>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">排序</span>
              <Select
                value={options.value.sort}
                options={SORT_OPTIONS}
                class="unit-pane__select"
                onChange={(v: ListTransformOptions['sort']) => (options.value = { ...options.value, sort: v })}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">大小写</span>
              <Select
                value={options.value.caseTransform}
                options={CASE_OPTIONS}
                class="unit-pane__select"
                onChange={(v: ListTransformOptions['caseTransform']) => (options.value = { ...options.value, caseTransform: v })}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">分隔符</span>
              <Select
                value={options.value.separator}
                options={SEPARATOR_OPTIONS}
                class="unit-pane__select"
                onChange={(v: string) => (options.value = { ...options.value, separator: v })}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">前缀</span>
              <Input
                value={options.value.prefix}
                placeholder="如 '"
                onChange={(e: { target: { value: string } }) => (options.value = { ...options.value, prefix: e.target.value })}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">后缀</span>
              <Input
                value={options.value.suffix}
                placeholder="如 ',"
                onChange={(e: { target: { value: string } }) => (options.value = { ...options.value, suffix: e.target.value })}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">输入（每行一项）</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 8, maxRows: 18 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">输出</span>
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 8, maxRows: 18 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制结果')}>
              复制结果
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
