import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { simplifiedToTraditional, traditionalToSimplified } from '../utils/chineseText'

export const routeMeta: RouteMeta = {
  title: '简繁转换',
  description: '简体中文与繁体中文互转（内置精选高频字表）。',
  keywords: ['简繁转换', '繁体', '简体', '中文'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Direction = 'toTraditional' | 'toSimplified'

/** 简繁转换（W3），内核见 utils/chineseText.ts */
export default defineComponent({
  name: 'ToolsSimplifiedTraditionalConverter',
  setup() {
    const direction = ref<Direction>('toTraditional')
    const input = ref('攒点工具，为开发者服务')

    const output = computed(() => {
      if (!input.value.trim()) return ''
      return direction.value === 'toTraditional'
        ? simplifiedToTraditional(input.value)
        : traditionalToSimplified(input.value)
    })

    return () => (
      <ToolPageShell title="简繁转换" description="简体 ↔ 繁体互转，精选高频字表，未收录字原样保留。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={direction.value}
              onChange={(e: { target: { value: Direction } }) => (direction.value = e.target.value)}
            >
              <Radio.Button value="toTraditional">简 → 繁</Radio.Button>
              <Radio.Button value="toSimplified">繁 → 简</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">{direction.value === 'toTraditional' ? '简体' : '繁体'}</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 8, maxRows: 18 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">{direction.value === 'toTraditional' ? '繁体' : '简体'}</span>
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 8, maxRows: 18 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制结果')}>
              复制结果
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
