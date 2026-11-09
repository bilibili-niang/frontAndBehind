/**
 * 日历热力图（需求 §6 CalendarHeatmap；附录 C.9 #1）
 *
 * 日涨跌幅热力：同日多源/多标的 changePct 均值 → 红正绿负（A股口径，visualMap 双色）。
 * 展示近一年区间（数据不足时自动收缩到实际范围）。
 */
import { defineComponent, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'
import * as echarts from 'echarts/core'
import { CalendarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { HeatmapChart } from 'echarts/charts'
import { UniversalTransition } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import type { MarketQuoteRow } from '@/api/market'

echarts.use([HeatmapChart, CalendarComponent, TooltipComponent, VisualMapComponent, UniversalTransition, CanvasRenderer])

export default defineComponent({
  name: 'MarketCalendarHeatmap',
  props: {
    records: { type: Array as PropType<MarketQuoteRow[]>, default: () => [] }
  },
  setup(props) {
    const el = ref<HTMLDivElement | null>(null)
    let chart: echarts.ECharts | null = null

    const render = () => {
      if (!chart) return
      // 同日聚合：全部标的 changePct 均值（方向当日整体冷热）
      const byDate = new Map<string, { sum: number; n: number }>()
      for (const r of props.records) {
        if (r.changePct === null) continue
        const cur = byDate.get(r.tradeDate) ?? { sum: 0, n: 0 }
        cur.sum += r.changePct
        cur.n += 1
        byDate.set(r.tradeDate, cur)
      }
      const data = Array.from(byDate.entries())
        .map(([d, v]) => [d, Number((v.sum / v.n).toFixed(2))])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      if (data.length === 0) {
        chart.clear()
        return
      }
      const first = String(data[0][0])
      const last = String(data[data.length - 1][0])
      const year = first.slice(0, 4)
      chart.setOption({
        tooltip: {
          formatter: (p: any) => `${p.value[0]} 日均涨跌 ${p.value[1] > 0 ? '+' : ''}${p.value[1]}%`
        },
        visualMap: {
          min: -2,
          max: 2,
          calculable: true,
          orient: 'horizontal',
          left: 'center',
          top: 0,
          inRange: { color: ['#52c41a', '#ffffff', '#f5222d'] }
        },
        calendar: {
          top: 56,
          left: 48,
          right: 16,
          cellSize: ['auto', 16],
          range: [first, last],
          yearLabel: { show: false },
          monthLabel: { nameMap: 'ZH' },
          dayLabel: { nameMap: 'ZH', firstDay: 1 }
        },
        series: [
          {
            type: 'heatmap',
            coordinateSystem: 'calendar',
            data
          }
        ]
      })
      void year
    }

    onMounted(() => {
      if (!el.value) return
      chart = echarts.init(el.value)
      render()
    })
    watch(() => props.records, render, { deep: false })
    onBeforeUnmount(() => {
      chart?.dispose()
      chart = null
    })

    return () => <div ref={el} class="ice-calendar-heatmap" />
  }
})
