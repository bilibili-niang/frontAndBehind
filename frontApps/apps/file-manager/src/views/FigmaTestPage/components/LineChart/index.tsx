import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts'
import './index.scss'

/**
 * 折线图组件
 * 
 * 基于 Figma 设计稿实现的简单折线图
 * 展示时间-资产出入库数量趋势
 */

interface ChartData {
  label: string
  value: number
}

export default defineComponent({
  name: 'LineChart',
  setup() {
    const chartRef = ref<HTMLDivElement>()

    const chartData: ChartData[] = [
      { label: '1月', value: 65 },
      { label: '2月', value: 78 },
      { label: '3月', value: 90 },
      { label: '4月', value: 81 },
      { label: '5月', value: 95 },
      { label: '6月', value: 110 },
      { label: '7月', value: 125 },
      { label: '8月', value: 118 },
      { label: '9月', value: 135 },
      { label: '10月', value: 142 },
      { label: '11月', value: 158 },
      { label: '12月', value: 168 }
    ]

    let chart: echarts.ECharts | null = null

    const renderChart = () => {
      if (!chartRef.value) return
      chart ??= echarts.init(chartRef.value)
      chart.setOption({
        grid: { left: 42, right: 18, top: 28, bottom: 34, containLabel: false },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: chartData.map(item => item.label),
          axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
          axisTick: { show: false },
          axisLabel: { color: 'rgba(255,255,255,0.55)', interval: 1, fontSize: 12 }
        },
        yAxis: {
          type: 'value',
          splitLine: { lineStyle: { color: 'rgba(255,255,255,0.14)', type: 'dashed' } },
          axisLabel: { color: 'rgba(255,255,255,0.58)', fontSize: 12 },
          axisTick: { show: false },
          axisLine: { show: false }
        },
        series: [{
          name: '入库',
          type: 'line',
          data: chartData.map(item => item.value),
          smooth: true,
          symbol: 'circle',
          symbolSize: 10,
          lineStyle: { color: '#33a3ff', width: 3, cap: 'round' },
          itemStyle: { color: '#33a3ff', borderColor: '#33a3ff', borderWidth: 0 },
          areaStyle: { color: 'rgba(74, 166, 255, 0.18)' }
        }],
        tooltip: { trigger: 'axis', axisPointer: { type: 'line' } },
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
      <div class="line-chart">
        <div class="chart-header">
          <h3 class="panel-title chart-title">时间-资产出入库数量</h3>
          <div class="chart-legend">
            <span class="legend-item">
              <span class="legend-dot legend-dot-in"></span>
              入库
            </span>
          </div>
        </div>
        <div class="chart-canvas" ref={chartRef} />
      </div>
    )
  }
})
