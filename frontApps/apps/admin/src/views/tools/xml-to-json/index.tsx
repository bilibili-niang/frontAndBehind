import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'XML 转 JSON',
  description: '把 XML 粘贴转换为 JSON。',
  keywords: ['xml', 'xml to json', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** XML 转 JSON（W2）：TransformPane 薄壳，转换内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsXmlToJson',
  setup() {
    return () => (
      <ToolPageShell title="XML 转 JSON" description="把 XML 粘贴转换为 JSON。">
        <TransformPane
          placeholder="在此粘贴您的 XML 内容…"
          transform={FORMAT_ADAPTERS['xml-to-json']}
          emptyHint="粘贴内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
