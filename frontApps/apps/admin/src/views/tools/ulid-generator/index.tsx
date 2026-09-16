import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { generateUlid } from '../utils/securityUtils'

export const routeMeta: RouteMeta = {
  title: '排序唯一标识生成器',
  description: '批量生成 ULID（时间有序唯一标识），原始 / JSON 两种输出格式。',
  keywords: ['ulid', '唯一标识', '排序 id'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type OutputFormat = 'raw' | 'json'

/** ULID 生成器（W2）：批量 + 原始/JSON 输出，内核见 utils/securityUtils.ts */
export default defineComponent({
  name: 'ToolsUlidGenerator',
  setup() {
    const format = ref<OutputFormat>('raw')
    const seed = ref(0)

    const ulids = computed<string[]>(() => {
      void seed.value
      return Array.from({ length: 5 }, () => generateUlid())
    })

    const output = computed(() => {
      if (format.value === 'json') return JSON.stringify(ulids.value, null, 2)
      return ulids.value.join('\n')
    })

    return () => (
      <ToolPageShell title="排序唯一标识生成器" description="ULID 按时间排序、26 字符 Crockford base32，本地生成。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={format.value}
              onChange={(e: { target: { value: OutputFormat } }) => (format.value = e.target.value)}
            >
              <Radio.Button value="raw">原始格式</Radio.Button>
              <Radio.Button value="json">JSON 数组</Radio.Button>
            </Radio.Group>
            <Button onClick={() => (seed.value += 1)}>刷新</Button>
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__result">
            <span class="tool-plain__label">生成结果（{ulids.value.length} 条）</span>
            <div class="tool-plain__result-row">
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 5, maxRows: 12 }} />
              <Button type="primary" onClick={() => copyTextWithToast(output.value, '已复制全部 ULID')}>
                复制全部
              </Button>
            </div>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
