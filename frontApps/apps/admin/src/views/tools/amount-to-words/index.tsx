import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { amountToChineseWords } from '../utils/chineseText'

export const routeMeta: RouteMeta = {
  title: '金额大写转换',
  description: '人民币金额转中文大写（壹贰叁…元角分整），按央行规范处理零的补省。',
  keywords: ['金额大写', '人民币', '大写金额', '发票'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 金额大写（W3），内核见 utils/chineseText.ts */
export default defineComponent({
  name: 'ToolsAmountToWords',
  setup() {
    const input = ref('12345.67')

    const result = computed(() => {
      if (!input.value.trim()) return { ok: true as const, text: '' }
      try {
        return { ok: true as const, text: amountToChineseWords(input.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    return () => (
      <ToolPageShell title="金额大写转换" description="输入金额（元），输出人民币大写。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">金额（元，支持逗号分隔）</span>
          <Input
            value={input.value}
            placeholder="如 12345.67"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <div class="tool-plain__result">
              <span class="tool-plain__label">大写金额</span>
              <div class="tool-plain__result-row">
                <Input value={result.value.text} readonly onChange={() => {}} />
                <Button
                  type="primary"
                  disabled={!result.value.text}
                  onClick={() => copyTextWithToast(result.value.ok ? result.value.text : '', '已复制大写金额')}
                >
                  复制
                </Button>
              </div>
            </div>
          )}
          <p class="tool-plain__label">规则：按《支付结算办法》——零的补省、角后无分补「整」、金额到分。</p>
        </div>
      </ToolPageShell>
    )
  }
})
