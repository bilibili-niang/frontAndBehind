import { defineComponent, computed, ref } from 'vue'
import { Input, Select } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { commonBases, convertBase } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '进制转换器',
  description: '2~36 进制任意互转，输入数字与进制即输出二进制、八进制、十进制、十六进制。',
  keywords: ['进制转换', '二进制', '八进制', '十六进制', 'binary', 'hex'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const RADIX_OPTIONS = Array.from({ length: 35 }, (_, i) => ({
  label: `${i + 2} 进制`,
  value: i + 2
}))

/**
 * 进制转换器（W2）：输入数字 + 输入进制 → 常用四进制一览 + 自定义目标进制。
 * 内核见 utils/textTransform.ts（convertBase）。
 */
export default defineComponent({
  name: 'ToolsBaseConverter',
  setup() {
    const input = ref('255')
    const fromRadix = ref(10)
    const toRadix = ref(16)

    const radixError = computed(() => {
      if (!input.value.trim()) return ''
      try {
        convertBase(input.value, fromRadix.value, toRadix.value)
        return ''
      } catch (e) {
        return (e as Error).message
      }
    })

    const bases = computed(() => {
      if (!input.value.trim() || radixError.value) return []
      try {
        return commonBases(input.value, fromRadix.value)
      } catch {
        return []
      }
    })

    const target = computed(() => {
      if (!input.value.trim() || radixError.value) return ''
      try {
        return convertBase(input.value, fromRadix.value, toRadix.value)
      } catch {
        return ''
      }
    })

    return () => (
      <ToolPageShell title="进制转换器" description="输入数字与其进制，实时输出各进制表示。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">数字</span>
              <Input
                value={input.value}
                placeholder="如 255 或 ff"
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">输入进制</span>
              <Select
                value={fromRadix.value}
                options={RADIX_OPTIONS}
                class="unit-pane__select"
                onChange={(v: number) => (fromRadix.value = v)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">目标进制</span>
              <Select
                value={toRadix.value}
                options={RADIX_OPTIONS}
                class="unit-pane__select"
                onChange={(v: number) => (toRadix.value = v)}
              />
            </div>
          </div>
          {radixError.value ? (
            <div class="transform-pane__error" role="alert">{radixError.value}</div>
          ) : (
            <>
              <div class="tool-plain__divider" />
              <div class="tool-plain__result">
                <span class="tool-plain__label">目标结果</span>
                <span class="tool-plain__big-number">{target.value || '—'}</span>
              </div>
              <div class="tool-plain__divider" />
              <div class="tool-plain__result">
                <span class="tool-plain__label">常用进制</span>
                <div class="unit-pane__grid">
                  {bases.value.map((b) => (
                    <div key={b.label} class="unit-pane__row-static">
                      <span class="unit-pane__row-name">{b.label}</span>
                      <span class="unit-pane__row-value">{b.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
