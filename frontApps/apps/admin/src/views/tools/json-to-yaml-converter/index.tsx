import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'JSON 转 YAML',
  description: '把 JSON 粘贴转换为 YAML。',
  keywords: ['json', 'json to yaml converter', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** JSON 转 YAML（W2）：TransformPane 薄壳，转换内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsJsonToYaml',
  setup() {
    return () => (
      <ToolPageShell title="JSON 转 YAML" description="把 JSON 粘贴转换为 YAML。">
        <TransformPane
          placeholder="在此粘贴您的 JSON…"
          transform={FORMAT_ADAPTERS['json-to-yaml-converter']}
          emptyHint="粘贴内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
