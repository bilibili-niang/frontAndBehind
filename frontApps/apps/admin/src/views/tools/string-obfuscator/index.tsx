import { defineComponent, computed, ref } from 'vue'
import { Button, Input, InputNumber, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { obfuscateWithZeroWidth, stripZeroWidth } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '文字混淆工具',
  description: '零宽字符插入混淆文本，肉眼无差异但可防简单比对抓取，附清除功能。',
  keywords: ['混淆', '零宽字符', '反爬', '隐形字符'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Mode = 'obfuscate' | 'strip'

/** 零宽字符混淆（W3），内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsStringObfuscator',
  setup() {
    const mode = ref<Mode>('obfuscate')
    const input = ref('')
    const everyNth = ref(1)

    const output = computed(() => {
      if (!input.value) return ''
      if (mode.value === 'strip') return stripZeroWidth(input.value)
      return obfuscateWithZeroWidth(input.value, everyNth.value)
    })

    const hiddenCount = computed(() => {
      if (!input.value) return 0
      return (stripZeroWidth(input.value).length !== input.value.length ? '含' : '不含') as string
    })

    return () => (
      <ToolPageShell title="文字混淆工具" description="在字符间插入零宽空格（U+200B），复制出去肉眼无差异。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={mode.value}
              onChange={(e: { target: { value: Mode } }) => (mode.value = e.target.value)}
            >
              <Radio.Button value="obfuscate">混淆</Radio.Button>
              <Radio.Button value="strip">清除零宽字符</Radio.Button>
            </Radio.Group>
            {mode.value === 'obfuscate' ? (
              <div class="tool-plain__field">
                <span class="tool-plain__label">每 N 个字符插一个</span>
                <InputNumber
                  value={everyNth.value}
                  min={1}
                  max={20}
                  precision={0}
                  onChange={(v: number | string | null) =>
                    (everyNth.value = Math.min(20, Math.max(1, Math.floor(Number(v) || 1))))
                  }
                />
              </div>
            ) : null}
          </div>
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">输入{mode.value === 'strip' ? `（${hiddenCount.value}零宽字符）` : ''}</span>
          <Input type="textarea"
            value={input.value}
            autoSize={{ minRows: 4, maxRows: 10 }}
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">输出</span>
          <div class="tool-plain__result-row">
            <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 4, maxRows: 10 }} />
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制结果')}>
              复制
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
