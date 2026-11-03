import { defineComponent, computed, ref } from 'vue'
import { Input, InputNumber, Radio } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { calculateLife } from '../utils/financeCalc'

export const routeMeta: RouteMeta = {
  title: '人生计算器',
  description: '出生日期计算已活天数、人生进度条、下一个整千天、退休与生日倒计时。',
  keywords: ['人生', '进度', '已活天数', '退休', '倒计时'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 人生计算器（W2），内核见 utils/financeCalc.ts */
export default defineComponent({
  name: 'ToolsLifeCalculator',
  setup() {
    const birth = ref('1998-06-15')
    const expectancy = ref(78)
    const gender = ref<'male' | 'female'>('male')

    const result = computed(() => {
      try {
        return { ok: true as const, data: calculateLife(birth.value, expectancy.value, gender.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    const rows = computed(() => {
      if (!result.value.ok) return []
      const d = result.value.data
      return [
        { label: '已活天数', value: `${d.livedDays.toLocaleString('zh-CN')} 天（${d.livedWeeks.toLocaleString('zh-CN')} 周）` },
        { label: '人生进度', value: `${d.progressPercent}%（${d.remainDays.toLocaleString('zh-CN')} 天剩余）` },
        { label: '下一个整千天', value: d.nextRoundDay ? `第 ${d.nextRoundDay.days.toLocaleString('zh-CN')} 天 · ${d.nextRoundDay.date}（还有 ${d.nextRoundDay.inDays} 天）` : '—' },
        { label: '下一个生日', value: `${d.nextBirthday.date}（还有 ${d.nextBirthday.inDays} 天，满 ${d.nextBirthday.turningAge} 岁）` },
        { label: '退休日（渐进式默认）', value: `${d.retireDate}（${d.retireInDays > 0 ? `还有 ${d.retireInDays.toLocaleString('zh-CN')} 天` : '已退休'}）` }
      ]
    })

    return () => (
      <ToolPageShell title="人生计算器" description="算一算人生进度与关键节点，数据不出浏览器。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">出生日期</span>
              <Input
                type="date"
                value={birth.value}
                onChange={(e: { target: { value: string } }) => (birth.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">预期寿命（岁）</span>
              <InputNumber
                value={expectancy.value}
                min={1}
                max={150}
                precision={0}
                onChange={(v: number | string | null) => (expectancy.value = Math.min(150, Math.max(1, Math.floor(Number(v) || 78))))}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">性别（关联退休年龄）</span>
              <Radio.Group
                value={gender.value}
                onChange={(e: { target: { value: 'male' | 'female' } }) => (gender.value = e.target.value)}
              >
                <Radio.Button value="male">男（63 退休）</Radio.Button>
                <Radio.Button value="female">女（58 退休）</Radio.Button>
              </Radio.Group>
            </div>
          </div>
          <div class="tool-plain__divider" />
          {!result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <div class="unit-pane__grid">
              {rows.value.map((row) => (
                <div key={row.label} class="unit-pane__row-static unit-pane__row--wide">
                  <span class="unit-pane__row-name">{row.label}</span>
                  <span class="unit-pane__row-value">{row.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
