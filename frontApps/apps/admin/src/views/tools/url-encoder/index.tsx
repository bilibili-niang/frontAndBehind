import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { urlDecode, urlEncode } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '网址编码/解码',
  description: 'URL 百分号编码与解码双向转换（encodeURIComponent 语义）。',
  keywords: ['url', '编码', '解码', 'percent encoding', '百分号'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'encode' | 'decode'

/** 网址编码/解码（W2）：方向切换 + TransformPane，内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsUrlEncoder',
  setup() {
    const direction = ref<Direction>('encode')

    return () => (
      <ToolPageShell title="网址编码/解码" description="URL 百分号编码与解码双向转换。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="encode">编码</Radio.Button>
              <Radio.Button value="decode">解码</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <TransformPane
            placeholder={direction.value === 'encode' ? '在此输入要编码的文本…' : '在此粘贴已编码的 URL…'}
            transform={direction.value === 'encode' ? urlEncode : urlDecode}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
