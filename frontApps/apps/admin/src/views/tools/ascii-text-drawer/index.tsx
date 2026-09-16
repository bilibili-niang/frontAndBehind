import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { renderAsciiArt } from '../utils/asciiFont'

export const routeMeta: RouteMeta = {
  title: '字符画生成器',
  description: '文本转 5 行点阵 ASCII 艺术字（A-Z、0-9 与常用符号）。',
  keywords: ['ascii', '字符画', '艺术字', 'banner'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** ASCII 艺术字（W3），字体见 utils/asciiFont.ts */
export default defineComponent({
  name: 'ToolsAsciiTextDrawer',
  setup() {
    const text = ref('ZANDIAN')
    const fillChar = ref('#')

    const art = computed(() => (text.value.trim() ? renderAsciiArt(text.value, fillChar.value || '#') : ''))

    return () => (
      <ToolPageShell title="字符画生成器" description="输入文本生成 5 行点阵艺术字，可自定义填充字符。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">文本（A-Z 0-9 与 ! ? . - _）</span>
              <Input
                value={text.value}
                placeholder="如 ZANDIAN"
                onChange={(e: { target: { value: string } }) => (text.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">填充字符（1 位）</span>
              <Input
                value={fillChar.value}
                onChange={(e: { target: { value: string } }) => (fillChar.value = e.target.value.slice(0, 1) || '#')}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <pre class="ascii-pane__art">{art.value || '—'}</pre>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!art.value} onClick={() => copyTextWithToast(art.value, '已复制字符画')}>
              复制
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
