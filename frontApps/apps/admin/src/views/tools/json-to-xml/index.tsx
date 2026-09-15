import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'JSON 转 XML',
  description: '把 JSON 粘贴转换为 XML（根节点固定为 root）。',
  keywords: ['json', 'json to xml', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** JSON 转 XML（W2）：TransformPane 薄壳，转换内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsJsonToXml',
  setup() {
    return () => (
      <ToolPageShell title="JSON 转 XML" description="把 JSON 粘贴转换为 XML（根节点固定为 root）。">
        <TransformPane
          placeholder="在此粘贴您的 JSON 内容…"
          transform={FORMAT_ADAPTERS['json-to-xml']}
          emptyHint="粘贴内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
