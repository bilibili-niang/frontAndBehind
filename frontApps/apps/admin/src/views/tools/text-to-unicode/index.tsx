import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { textToUnicodeEscape, unicodeEscapeToText } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '文本转 Unicode 编码',
  description: '文本与 \\uXXXX Unicode 转义双向转换。',
  keywords: ['unicode', '转义', '编码', '码点'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'toUnicode' | 'toText'

/** 文本 ↔ Unicode 转义（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsTextToUnicode',
  setup() {
    const direction = ref<Direction>('toUnicode')

    return () => (
      <ToolPageShell title="文本转 Unicode 编码" description="文本与 \\uXXXX 转义双向转换（支持 \\u{...} 码点）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="toUnicode">文本 → Unicode</Radio.Button>
              <Radio.Button value="toText">Unicode → 文本</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <TransformPane
            placeholder={
              direction.value === 'toUnicode'
                ? '输入文本，如 攒点工具…'
                : '粘贴转义串，如 \\u652f\\u70b9…'
            }
            transform={direction.value === 'toUnicode' ? textToUnicodeEscape : unicodeEscapeToText}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
