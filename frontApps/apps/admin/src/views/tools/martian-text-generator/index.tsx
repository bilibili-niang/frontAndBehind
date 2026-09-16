import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { toMartian } from '../utils/chineseText'

export const routeMeta: RouteMeta = {
  title: '火星文生成器',
  description: '把简体中文转成火星文异体字（莪媞、什庅…），趣味转换。',
  keywords: ['火星文', '非主流', '异体字', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 火星文生成器（W3），内核见 utils/chineseText.ts */
export default defineComponent({
  name: 'ToolsMartianTextGenerator',
  setup() {
    const input = ref('我是谁我在哪里')

    const output = computed(() => (input.value.trim() ? toMartian(input.value) : ''))

    return () => (
      <ToolPageShell title="火星文生成器" description="简体中文 → 火星文异体字，未收录字原样保留。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">输入</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 6, maxRows: 14 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">火星文</span>
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 6, maxRows: 14 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制火星文')}>
              复制结果
            </Button>
          </div>
          <p class="tool-plain__label">说明：映射表为常用趣味异体字，非严谨文字学转换。</p>
        </div>
      </ToolPageShell>
    )
  }
})
