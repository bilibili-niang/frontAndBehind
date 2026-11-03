import { defineComponent, computed, ref } from 'vue'
import { InputNumber, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { changePercent, percentageOf, whatPercent } from '../utils/financeCalc'

export const routeMeta: RouteMeta = {
  title: '百分比计算器',
  description: '求数值的百分比、占比与增降幅，三种模式双向换算。',
  keywords: ['百分比', '占比', '增幅', '降幅', '换算'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Mode = 'of' | 'what' | 'change'

const MODE_HINT: Record<Mode, string> = {
  of: 'X 的 Y% 是多少',
  what: 'X 是 Y 的百分之多少',
  change: '从 X 到 Y 增/降了百分之几'
}

/** 百分比计算器（W2）：三模式输入即算，内核见 utils/financeCalc.ts */
export default defineComponent({
  name: 'ToolsPercentageCalculator',
  setup() {
    const mode = ref<Mode>('of')
    const a = ref<number>(200)
    const b = ref<number>(15)

    const firstLabel = computed(() => (mode.value === 'change' ? '原值' : '数值 X'))
    const secondLabel = computed(() => (mode.value === 'of' ? '百分比 Y（%）' : mode.value === 'what' ? '总值 Y' : '新值'))

    const result = computed<string>(() => {
      if (!Number.isFinite(a.value) || !Number.isFinite(b.value)) return '—'
      if (mode.value === 'of') return `${percentageOf(a.value, b.value)}`
      if (mode.value === 'what') {
        const pct = whatPercent(a.value, b.value)
        return Number.isNaN(pct) ? '总值为 0，无法计算' : `${pct}%`
      }
      const pct = changePercent(a.value, b.value)
      if (Number.isNaN(pct)) return '原值为 0，无法计算'
      return `${pct > 0 ? '+' : ''}${pct}%（${pct > 0 ? '增' : pct < 0 ? '降' : '持平'}）`
    })

    return () => (
      <ToolPageShell title="百分比计算器" description="三种模式：求百分比、求占比、求增降幅。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Radio.Group
              value={mode.value}
              onChange={(e: { target: { value: Mode } }) => (mode.value = e.target.value)}
            >
              <Radio.Button value="of">求百分比</Radio.Button>
              <Radio.Button value="what">求占比</Radio.Button>
              <Radio.Button value="change">求增降幅</Radio.Button>
            </Radio.Group>
          </div>
          <div class="tool-plain__divider" />
          <p class="tool-plain__label">{MODE_HINT[mode.value]}</p>
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">{firstLabel.value}</span>
              <InputNumber
                value={a.value}
                onChange={(v: number | string | null) => (a.value = Number(v) || 0)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">{secondLabel.value}</span>
              <InputNumber
                value={b.value}
                onChange={(v: number | string | null) => (b.value = Number(v) || 0)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">结果</span>
          <span class="tool-plain__big-number">{result.value}</span>
        </div>
      </ToolPageShell>
    )
  }
})
