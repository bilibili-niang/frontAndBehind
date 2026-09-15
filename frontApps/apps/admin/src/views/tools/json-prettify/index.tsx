import { defineComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'

export const routeMeta: RouteMeta = {
  title: 'JSON 格式化',
  description: 'JSON 缩进美化：支持 2/4 空格与 Tab 缩进，解析错误精确定位。',
  keywords: ['json', '格式化', '美化', 'prettify'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Indent = '2' | '4' | 'tab'

const indentValue = (indent: Indent): string | number => (indent === 'tab' ? '\t' : Number(indent))

/** JSON 格式化（FR 实测口径：缩进可调 + 错误内联） */
export default defineComponent({
  name: 'ToolsJsonPrettify',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const indent = ref<Indent>(route.query.indent === '4' || route.query.indent === 'tab' ? route.query.indent : '2')

    watch(indent, (v) => {
      router.replace({ query: { ...route.query, indent: v } }).catch(() => {})
    })

    const transform = (raw: string) => {
      const parsed = JSON.parse(raw)
      return JSON.stringify(parsed, null, indentValue(indent.value))
    }

    return () => (
      <ToolPageShell title="JSON 格式化" description="JSON 缩进美化：支持 2/4 空格与 Tab 缩进。">
        <div class="tool-plain__panel tool-plain__controls">
          <Radio.Group value={indent.value} onChange={(e: { target: { value: Indent } }) => (indent.value = e.target.value)}>
            <Radio.Button value="2">2 空格</Radio.Button>
            <Radio.Button value="4">4 空格</Radio.Button>
            <Radio.Button value="tab">Tab</Radio.Button>
          </Radio.Group>
        </div>
        <TransformPane
          placeholder='在此粘贴原始 JSON，例如：{"hello":"world"}'
          transform={transform}
          emptyHint="粘贴 JSON 后自动格式化"
        />
      </ToolPageShell>
    )
  }
})
