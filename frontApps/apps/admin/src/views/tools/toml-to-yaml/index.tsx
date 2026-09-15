import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'TOML 转 YAML',
  description: '把 TOML 粘贴转换为 YAML。',
  keywords: ['toml', 'toml to yaml', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** TOML 转 YAML（W2）：TransformPane 薄壳，转换内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsTomlToYaml',
  setup() {
    return () => (
      <ToolPageShell title="TOML 转 YAML" description="把 TOML 粘贴转换为 YAML。">
        <TransformPane
          placeholder="在此粘贴您的 TOML…"
          transform={FORMAT_ADAPTERS['toml-to-yaml']}
          emptyHint="粘贴内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
