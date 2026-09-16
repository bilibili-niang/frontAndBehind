import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { jsonToCsv } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: 'JSON 转 CSV',
  description: '对象数组 JSON 一键转换为 CSV 表格，自动合并全部字段。',
  keywords: ['json', 'csv', '转换', '表格'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** JSON 转 CSV（W2）：TransformPane 薄壳，内核见 utils/jsonTools.ts */
export default defineComponent({
  name: 'ToolsJsonToCsv',
  setup() {
    return () => (
      <ToolPageShell title="JSON 转 CSV" description="对象数组 JSON（或 { data: [...] }）转 CSV，自动合并字段。">
        <TransformPane
          placeholder='在此粘贴 JSON，如 [{"name":"攒点","wave":2}]'
          transform={jsonToCsv}
          emptyHint="粘贴 JSON 后自动转换"
        />
      </ToolPageShell>
    )
  }
})
