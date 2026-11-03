import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { escapeHtmlEntities, unescapeHtmlEntities } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: 'HTML 特殊字符转换',
  description: 'HTML 实体转义与反转义（&amp; &lt; &#x… 等），双向转换。',
  keywords: ['html', '实体', '转义', 'entity', 'escape'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'escape' | 'unescape'

/** HTML 实体转换（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsHtmlEntities',
  setup() {
    const direction = ref<Direction>('escape')

    return () => (
      <ToolPageShell title="HTML 特殊字符转换" description="实体转义/反转义双向转换，支持命名与数字实体。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="escape">转义</Radio.Button>
              <Radio.Button value="unescape">反转义</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <TransformPane
            placeholder={direction.value === 'escape' ? '<div class="a">文本</div>…' : '&lt;div&gt;&amp;nbsp;…'}
            transform={direction.value === 'escape' ? escapeHtmlEntities : unescapeHtmlEntities}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
