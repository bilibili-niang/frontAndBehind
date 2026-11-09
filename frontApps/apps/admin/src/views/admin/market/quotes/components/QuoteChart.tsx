/**
 * 收盘价折线图（需求 §6 QuoteChart；附录 C.9 #1）
 *
 * echarts/core 按需注册；按 symbol 分组多线（≤8 条防糊），数据来自当前页行情快照。
 * 红涨绿跌语义用于 tooltip 涨跌幅着色，主线用主题色区分标的。
 */
import { defineComponent, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { UniversalTransition } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import type { MarketQuoteRow } from '@/api/market'
import { changeText } from '@/constants/market'

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, UniversalTransition, CanvasRenderer])

const SERIES_COLORS = ['#5b8ff9', '#5ad8a6', '#f6bd16', '#e8684a', '#9270ca', '#ff9d4d', '#2ca1c9', '#7262fd']

export default defineComponent({
  name: 'MarketQuoteChart',
  props: {
    records: { type: Array as PropType<MarketQuoteRow[]>, default: () => [] }
  },
  setup(props) {
    const el = ref<HTMLDivElement | null>(null)
    let chart: echarts.ECharts | null = null

    const render = () => {
      if (!chart) return
      const bySymbol = new Map<string, MarketQuoteRow[]>()
      for (const r of props.records) {
        if (r.close === null) continue
        if (!bySymbol.has(r.symbol)) bySymbol.set(r.symbol, [])
        bySymbol.get(r.symbol)!.push(r)
      }
      const symbols = Array.from(bySymbol.keys()).slice(0, 8)
      const dates = Array.from(new Set(props.records.map(r => r.tradeDate))).sort()
      chart.setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params: any) => {
            if (!Array.isArray(params) || params.length === 0) return ''
            const lines = params.map((p: any) => {
              const row = bySymbol.get(p.seriesName)?.find(x => x.tradeDate === p.axisValue)
              const pct = row ? changeText(row.changePct) : ''
              return `${p.marker}${p.seriesName} ${Number(p.value).toFixed(4)} ${pct}`
            })
            return `${params[0].axisValue}<br/>${lines.join('<br/>')}`
          }
        },
        legend: { top: 0, type: 'scroll' },
        grid: { left: 48, right: 16, top: 32, bottom: 28 },
        xAxis: { type: 'category', data: dates },
        yAxis: { type: 'value', scale: true, axisLabel: { formatter: (v: number) => v.toFixed(2) } },
        series: symbols.map((symbol, i) => ({
          name: symbol,
          type: 'line',
          showSymbol: false,
          emphasis: { focus: 'series' },
          data: dates.map(d => bySymbol.get(symbol)?.find(x => x.tradeDate === d)?.close ?? null),
          color: SERIES_COLORS[i % SERIES_COLORS.length]
        }))
      })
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

    return () => <div ref={el} class="ice-quote-chart" />
  }
})
