import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'XML 格式化',
  description: 'XML 缩进美化，保留属性，粘贴即格式化。',
  keywords: ['xml', '格式化', '美化', '缩进'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** XML 格式化（W2）：TransformPane 薄壳，内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsXmlFormatter',
  setup() {
    return () => (
      <ToolPageShell title="XML 格式化" description="XML 缩进美化（保留属性），粘贴后自动格式化。">
        <TransformPane
          placeholder="在此粘贴您的 XML…"
          transform={FORMAT_ADAPTERS['xml-formatter']}
          emptyHint="粘贴内容后自动格式化"
        />
      </ToolPageShell>
    )
  }
})
