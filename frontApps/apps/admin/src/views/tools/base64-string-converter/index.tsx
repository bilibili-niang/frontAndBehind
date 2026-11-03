import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { base64Decode, base64Encode } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: 'Base64 编码/解码',
  description: '字符串与 Base64 双向转换，支持中文等 Unicode 字符。',
  keywords: ['base64', '编码', '解码', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'encode' | 'decode'

/** Base64 编码/解码（W2）：方向切换 + TransformPane，内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsBase64StringConverter',
  setup() {
    const direction = ref<Direction>('encode')

    return () => (
      <ToolPageShell title="Base64 编码/解码" description="字符串与 Base64 双向转换，支持中文等 Unicode 字符。">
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
            placeholder={direction.value === 'encode' ? '在此输入要编码的文本…' : '在此粘贴 Base64 字符串…'}
            transform={direction.value === 'encode' ? base64Encode : base64Decode}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
