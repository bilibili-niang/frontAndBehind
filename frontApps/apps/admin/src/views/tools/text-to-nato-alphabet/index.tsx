import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import { textToNato } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '字母代号转换',
  description: '把文本转成 NATO 音标字母（Alfa Bravo Charlie…），无线电口读场景。',
  keywords: ['nato', '音标字母', '无线电', '代号'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** NATO 音标转换（W3）：TransformPane 薄壳，内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsTextToNatoAlphabet',
  setup() {
    return () => (
      <ToolPageShell title="字母代号转换" description="文本 → NATO 音标字母（Alfa Bravo Charlie…）。">
        <TransformPane
          placeholder="输入文本，如 hello…"
          transform={textToNato}
          emptyHint="输入内容后自动转换"
        />
      </ToolPageShell>
    )
  }
})
