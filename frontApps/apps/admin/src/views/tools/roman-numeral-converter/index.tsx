import { defineComponent, ref } from 'vue'
import { Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import TransformPane from '../components/TransformPane/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { numberToRoman, romanToNumber } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '罗马数字转换器',
  description: '阿拉伯数字与罗马数字双向转换（1~3999），复制结果。',
  keywords: ['罗马数字', '数字转换', 'roman'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'toRoman' | 'toNumber'

/** 罗马数字转换器（W2）：方向切换 + TransformPane，内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsRomanNumeralConverter',
  setup() {
    const direction = ref<Direction>('toRoman')

    return () => (
      <ToolPageShell title="罗马数字转换器" description="阿拉伯数字与罗马数字双向转换（支持 1~3999）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="toRoman">数字 → 罗马</Radio.Button>
              <Radio.Button value="toNumber">罗马 → 数字</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <TransformPane
            placeholder={
              direction.value === 'toRoman' ? '输入 1~3999 的整数，如 2026…' : '输入罗马数字，如 MMXXVI…'
            }
            transform={direction.value === 'toRoman' ? numberToRoman : romanToNumber}
            emptyHint="输入内容后自动转换"
          />
        </div>
      </ToolPageShell>
    )
  }
})
