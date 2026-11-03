import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { analyzeText, cleanText } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '文本统计',
  description: '字数、字符、行数、段落、字节统计，附文本清洗（去控制符/空白/重复行）。',
  keywords: ['字数', '统计', '文本清洗', '字符数'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 文本统计（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsTextStatistics',
  setup() {
    const input = ref('')
    const stripControl = ref(false)
    const stripSpaces = ref(false)
    const dedupeLines = ref(false)

    const cleaned = computed(() =>
      cleanText(input.value, {
        stripControl: stripControl.value,
        stripSpaces: stripSpaces.value,
        dedupeLines: dedupeLines.value
      })
    )

    const stats = computed(() => analyzeText(cleaned.value))

    const rows = computed(() => [
      { label: '字符数（含空白）', value: stats.value.characters.toLocaleString('zh-CN') },
      { label: '字符数（不含空白）', value: stats.value.charactersNoSpaces.toLocaleString('zh-CN') },
      { label: '字数（中文按字 + 英文按词）', value: stats.value.words.toLocaleString('zh-CN') },
      { label: '中文字符', value: stats.value.cjkCharacters.toLocaleString('zh-CN') },
      { label: '行数', value: String(stats.value.lines) },
      { label: '段落数', value: String(stats.value.paragraphs) },
      { label: '句子数', value: String(stats.value.sentences) },
      { label: '字节数（UTF-8）', value: stats.value.bytes.toLocaleString('zh-CN') }
    ])

    return () => (
      <ToolPageShell title="文本统计" description="粘贴文本即时统计，可先清洗再统计。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">文本</span>
          <Input type="textarea"
            value={input.value}
            autoSize={{ minRows: 6, maxRows: 16 }}
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">清洗选项</span>
          <div class="tool-plain__controls">
            <Checkbox
              checked={stripControl.value}
              onChange={(e: { target: { checked: boolean } }) => (stripControl.value = e.target.checked)}
            >
              去控制字符
            </Checkbox>
            <Checkbox
              checked={stripSpaces.value}
              onChange={(e: { target: { checked: boolean } }) => (stripSpaces.value = e.target.checked)}
            >
              压缩空白
            </Checkbox>
            <Checkbox
              checked={dedupeLines.value}
              onChange={(e: { target: { checked: boolean } }) => (dedupeLines.value = e.target.checked)}
            >
              去重复行
            </Checkbox>
          </div>
          <div class="tool-plain__divider" />
          <div class="unit-pane__grid">
            {rows.value.map((row) => (
              <button
                key={row.label}
                class="unit-pane__row"
                onClick={() => copyTextWithToast(row.value, `已复制${row.label}`)}
              >
                <span class="unit-pane__row-name">{row.label}</span>
                <span class="unit-pane__row-value">{row.value}</span>
              </button>
            ))}
          </div>
          {cleaned.value !== input.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">清洗后文本</span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={cleaned.value} readonly autoSize={{ minRows: 4, maxRows: 10 }} />
                <Button onClick={() => copyTextWithToast(cleaned.value, '已复制清洗结果')}>复制</Button>
              </div>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
