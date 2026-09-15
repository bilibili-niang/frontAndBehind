import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { FORMAT_ADAPTERS } from '../utils/formatConvert'

export const routeMeta: RouteMeta = {
  title: 'YAML 到 TOML',
  description: '把 YAML 粘贴转换为 TOML。',
  keywords: ['yaml', 'yaml to toml', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** YAML 到 TOML（W2）：TransformPane 薄壳，转换内核见 utils/formatConvert.ts */
export default defineComponent({
  name: 'ToolsYamlToToml',
  setup() {
    return () => (
      <ToolPageShell title="YAML 到 TOML" description="把 YAML 粘贴转换为 TOML。">
        <TransformPane
          placeholder="在此粘贴您的 YAML…"
          transform={FORMAT_ADAPTERS['yaml-to-toml']}
          emptyHint="粘贴内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
