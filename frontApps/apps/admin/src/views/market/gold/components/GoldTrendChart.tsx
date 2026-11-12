/**
 * 黄金品种历史走势图（黄金行情监听 M1，.docs/11-12/黄金行情监听需求.md）
 *
 * echarts/core 按需注册 + chartTheme 统一主题适配（market 域惯例，禁止自起 echarts.init）；
 * 单品种单线，红涨绿跌只用于 tooltip 涨跌标注，主线走主题色。
 */
import { defineComponent, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { GoldQuoteRow } from '@/api/market'
import { getChartThemePalette } from '../../chartTheme'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

export default defineComponent({
  name: 'GoldTrendChart',
  props: {
    records: { type: Array as PropType<GoldQuoteRow[]>, default: () => [] },
    /** 图例名（品种展示名） */
    label: { type: String, default: '' }
  },
  setup(props) {
    const el = ref<HTMLDivElement | null>(null)
    let chart: echarts.ECharts | null = null
    // 容器宽度变化后画布不会自动重排，ResizeObserver 驱动 resize（chartTheme 先例）
    let ro: ResizeObserver | null = null

    const render = () => {
      if (!el.value || !props.records.length) return
      const palette = getChartThemePalette()
      const dates = props.records.map(r => r.tradeDate)
      const prices = props.records.map(r => (r.latestPrice === null ? null : Number(r.latestPrice)))
      const first = prices.find((p): p is number => p !== null)
      const last = [...prices].reverse().find((p): p is number => p !== null)
      const up = first !== undefined && last !== undefined && last >= first
      const lineColor = up ? '#f5222d' : '#52c41a' // 区间红涨绿跌（A股口径）

      chart?.setOption({
        backgroundColor: 'transparent',
        grid: { left: 56, right: 24, top: 28, bottom: 40 },
        tooltip: {
          trigger: 'axis',
          backgroundColor: palette.bgPopup,
          borderColor: palette.borderBase,
          textStyle: { color: palette.textBase, fontSize: 12 }
        },
        xAxis: {
          type: 'category',
          data: dates,
          axisLabel: { color: palette.textSecondary, fontSize: 11 },
          axisLine: { lineStyle: { color: palette.borderSplit } }
        },
        yAxis: {
          type: 'value',
          scale: true,
          axisLabel: { color: palette.textSecondary, fontSize: 11 },
          splitLine: { lineStyle: { color: palette.borderSplit } }
        },
        series: [
          {
            name: props.label || '金价',
            type: 'line',
            data: prices,
            symbol: 'circle',
            symbolSize: 5,
            lineStyle: { width: 2, color: lineColor },
            itemStyle: { color: lineColor }
          }
        ]
      })
    }

    const onThemeChange = () => render()

    onMounted(() => {
      if (!el.value) return
      chart = echarts.init(el.value)
      render()
      ro = new ResizeObserver(() => chart?.resize())
      ro.observe(el.value)
      window.addEventListener('theme-change', onThemeChange)
    })

    onBeforeUnmount(() => {
      window.removeEventListener('theme-change', onThemeChange)
      ro?.disconnect()
      ro = null
      chart?.dispose()
      chart = null
    })

    watch(() => props.records, () => render(), { deep: true })

    return () => <div ref={el} class="gold-trend-chart__canvas" />
  }
})
