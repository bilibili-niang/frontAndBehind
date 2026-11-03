import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { binaryToText, textToBinary } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '文本转二进制',
  description: '文本与二进制（UTF-8 字节 8 位组）双向转换。',
  keywords: ['二进制', '文本', '转换', 'binary'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'toBinary' | 'toText'

/** 文本 ↔ 二进制（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsTextToBinary',
  setup() {
    const direction = ref<Direction>('toBinary')

    return () => (
      <ToolPageShell title="文本转二进制" description="文本与二进制双向转换（UTF-8 字节流，空格分隔）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="toBinary">文本 → 二进制</Radio.Button>
              <Radio.Button value="toText">二进制 → 文本</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <TransformPane
            placeholder={
              direction.value === 'toBinary'
                ? '输入文本，如 Hello…'
                : '粘贴 8 位二进制组（空格分隔），如 01001000 01101001…'
            }
            transform={direction.value === 'toBinary' ? textToBinary : binaryToText}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
