/**
 * 命中曲线（需求 §6 HitCurve；附录 C.9 #2）
 *
 * 双系列：单轮基准涨跌柱（红涨绿跌 tooltip）+ 滚动命中率折线（近 N 轮窗口）。
 * 数据来自 GET /api/market/hit-stats 的 timeline（tradeDate+slot 升序）。
 */
import { defineComponent, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { UniversalTransition } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import type { HitTimelineItem } from '@/api/market'

echarts.use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, UniversalTransition, CanvasRenderer])

export default defineComponent({
  name: 'MarketHitCurve',
  props: {
    timeline: { type: Array as PropType<HitTimelineItem[]>, default: () => [] }
  },
  setup(props) {
    const el = ref<HTMLDivElement | null>(null)
    let chart: echarts.ECharts | null = null

    const render = () => {
      if (!chart) return
      const items = [...props.timeline].sort((a, b) =>
        a.tradeDate === b.tradeDate ? (a.slot > b.slot ? 1 : -1) : a.tradeDate > b.tradeDate ? 1 : -1
      )
      const labels = items.map(r => `${r.tradeDate.slice(5)} ${r.slot}`)
      const actuals = items.map(r => (r.actualChangePct === null || r.hit === null ? null : r.actualChangePct))
      // 滚动命中率（窗口 10 轮，仅计已回填轮次）
      const WINDOW = 10
      const hitRate: Array<number | null> = []
      let judged = 0
      let hitCount = 0
      for (const r of items) {
        if (r.hit !== null) {
          judged += 1
          if (r.hit) hitCount += 1
          hitRate.push(Number(((hitCount / judged) * 100).toFixed(1)))
        } else {
          hitRate.push(null)
        }
      }
      chart.setOption({
        tooltip: { trigger: 'axis' },
        legend: { top: 0 },
        grid: { left: 48, right: 48, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: labels },
        yAxis: [
          { type: 'value', name: '涨跌 %', axisLabel: { formatter: (v: number) => `${v}%` } },
          { type: 'value', name: '命中率', min: 0, max: 100, axisLabel: { formatter: (v: number) => `${v}%` } }
        ],
        series: [
          {
            name: '基准涨跌',
            type: 'bar',
            data: actuals,
            itemStyle: { color: (p: any) => (Number(p.value) >= 0 ? '#f5222d' : '#52c41a') }
          },
          {
            name: '滚动命中率',
            type: 'line',
            yAxisIndex: 1,
            data: hitRate,
            connectNulls: true,
            showSymbol: true,
            color: '#5b8ff9'
          }
        ]
      })
    }

    onMounted(() => {
      if (!el.value) return
      chart = echarts.init(el.value)
      render()
    })
    watch(() => props.timeline, render, { deep: false })
    onBeforeUnmount(() => {
      chart?.dispose()
      chart = null
    })

    return () => <div ref={el} class="ice-hit-curve" />
  }
})
