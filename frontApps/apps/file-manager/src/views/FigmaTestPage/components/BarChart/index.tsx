import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts'
import type { BarChartData } from '../../types'
import './index.scss'

export default defineComponent({
  name: 'BarChart',
  setup() {
    const chartRef = ref<HTMLDivElement>()
    const data: BarChartData[] = [
      { date: '2024-01', value: 85 },
      { date: '2024-02', value: 92 },
      { date: '2024-03', value: 78 },
      { date: '2024-04', value: 95 },
      { date: '2024-05', value: 88 },
      { date: '2024-06', value: 102 },
    ]

    let chart: echarts.ECharts | null = null

    const renderChart = () => {
      if (!chartRef.value) return
      chart ??= echarts.init(chartRef.value)
      chart.setOption({
        grid: { left: 28, right: 10, top: 22, bottom: 18, containLabel: true },
        xAxis: {
          type: 'category',
          data: data.map(item => item.date.slice(5)),
          axisTick: { show: false },
          axisLine: { lineStyle: { color: 'rgba(255,255,255,0.28)' } },
          axisLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12 }
        },
        yAxis: {
          type: 'value',
          splitLine: { show: true, lineStyle: { color: 'rgba(255,255,255,0.12)', type: 'dashed' } },
          axisLabel: { show: true, color: 'rgba(255,255,255,0.7)', fontSize: 11, margin: 8 },
          axisTick: { show: false },
          axisLine: { lineStyle: { color: 'rgba(255,255,255,0.28)' } }
        },
        series: [{
          type: 'bar',
          data: data.map(item => item.value),
          barWidth: 20,
          barCategoryGap: '42%',
          label: { show: true, position: 'top', color: '#fff', fontSize: 12, fontWeight: 700 },
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#f8b212' },
              { offset: 1, color: '#d98d02' }
            ])
          }
        }],
        tooltip: { trigger: 'axis' },
        animation: false
      })
    }

    onMounted(() => {
      renderChart()
      window.addEventListener('resize', renderChart)
    })

    onBeforeUnmount(() => {
      window.removeEventListener('resize', renderChart)
      chart?.dispose()
      chart = null
    })

    return () => (
      <div class="bar-chart">
        <div class="bar-chart-header">
          <h4 class="panel-title">告警-告警级别</h4>
        </div>
        <div class="bar-chart-container" ref={chartRef} />
      </div>
    )
  }
})
