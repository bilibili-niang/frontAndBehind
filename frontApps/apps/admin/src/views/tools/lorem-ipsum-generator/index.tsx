import { defineComponent, computed, ref } from 'vue'
import { Button, Input, InputNumber } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { generateLorem } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '占位文字生成器',
  description: '生成 Lorem Ipsum 占位段落，段数可调，本地随机。',
  keywords: ['lorem', '占位文字', '假文', 'dummy text'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Lorem 生成器（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsLoremIpsumGenerator',
  setup() {
    const paragraphs = ref(3)
    const seed = ref(0)

    const output = computed(() => {
      void seed.value
      return generateLorem(paragraphs.value)
    })

    return () => (
      <ToolPageShell title="占位文字生成器" description="生成 Lorem Ipsum 占位段落（3~8 句/段）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">段落数</span>
              <InputNumber
                value={paragraphs.value}
                min={1}
                max={20}
                precision={0}
                onChange={(v: number | string | null) =>
                  (paragraphs.value = Math.min(20, Math.max(1, Math.floor(Number(v) || 1))))
                }
              />
            </div>
            <Button onClick={() => (seed.value += 1)}>刷新</Button>
          </div>
          <div class="tool-plain__divider" />
          <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 8, maxRows: 20 }} />
          <div class="transform-pane__actions">
            <Button type="primary" onClick={() => copyTextWithToast(output.value, '已复制占位文字')}>
              复制
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
