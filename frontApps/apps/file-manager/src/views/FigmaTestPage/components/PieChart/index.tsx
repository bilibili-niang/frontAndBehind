import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts'
import type { PieChartData } from '../../types'
import './index.scss'

export default defineComponent({
  name: 'PieChart',
  setup() {
    const chartRef = ref<HTMLDivElement>()
    const data: PieChartData[] = [
      { name: '正常', value: 65, color: '#52c41a' },
      { name: '警告', value: 25, color: '#faad14' },
      { name: '严重', value: 10, color: '#f5222d' },
    ]

    const total = data.reduce((sum, item) => sum + item.value, 0)
    let chart: echarts.ECharts | null = null

    const renderChart = () => {
      if (!chartRef.value) return
      chart ??= echarts.init(chartRef.value)
      chart.setOption({
        tooltip: { trigger: 'item' },
        legend: { show: false },
        series: [{
          type: 'pie',
          radius: ['52%', '72%'],
          center: ['50%', '56%'],
          startAngle: 90,
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: { borderColor: '#1a2a4a', borderWidth: 2 },
          data: data.map(item => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })),
          emphasis: { scale: false }
        }],
        graphic: [
          { type: 'circle', left: '50%', top: '52%', shape: { r: 30 }, style: { fill: '#1a2a4a' } },
          { type: 'text', left: '50%', top: '46%', style: { text: String(total), fill: '#fff', fontSize: 22, fontWeight: 700, textAlign: 'center' } },
          { type: 'text', left: '50%', top: '56%', style: { text: '总数', fill: 'rgba(255,255,255,0.6)', fontSize: 10, textAlign: 'center' } }
        ],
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
      <div class="pie-chart">
        <div class="pie-chart-header">
          <h4 class="panel-title">告警级别分布</h4>
        </div>
        <div class="pie-chart-container">
          <div class="pie-svg" ref={chartRef} />
          <div class="pie-legend">
            {data.map((item, index) => (
              <div key={index} class={`legend-item legend-item-${index + 1}`}>
                <span class="legend-dot" />
                <span class="legend-name">{item.name}</span>
                <span class="legend-value">{item.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }
})
