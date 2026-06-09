import { defineComponent, ref, onMounted, onBeforeUnmount } from 'vue'
import * as echarts from 'echarts'
import './index.scss'

export default defineComponent({
  name: 'TopologyChart',
  setup() {
    const chartRef = ref<HTMLDivElement>()

    let chart: echarts.ECharts | null = null

    const renderChart = () => {
      if (!chartRef.value) return
      chart ??= echarts.init(chartRef.value)
      chart.setOption({
        series: [{
          type: 'graph',
          layout: 'none',
          roam: false,
          symbolSize: 60,
          label: {
            show: true,
            color: '#fff',
            fontSize: 12,
            formatter: '{b}',
            distance: 8
          },
          itemStyle: {
            color: '#1c2b55',
            borderColor: '#63cf1f',
            borderWidth: 4
          },
          lineStyle: {
            color: 'rgba(74, 166, 255, 0.8)',
            width: 2,
            type: 'dashed'
          },
          data: [
            { name: '存储设备', x: 24, y: 12, symbolSize: 58, itemStyle: { borderColor: '#33b7ff' } },
            { name: '安全网关', x: 78, y: 18, symbolSize: 48, itemStyle: { borderColor: '#f7aa11' } },
            { name: '核心服务器', x: 38, y: 36, symbolSize: 48, itemStyle: { borderColor: '#33b7ff' } },
            { name: '备份服务器', x: 64, y: 36, symbolSize: 48, itemStyle: { borderColor: '#33b7ff' } },
            { name: '核心交换机', x: 50, y: 58, symbolSize: 52, itemStyle: { borderColor: '#33b7ff' } },
            { name: '接入交换机A', x: 33, y: 78, symbolSize: 46, itemStyle: { borderColor: '#33b7ff' } },
            { name: '接入交换机B', x: 67, y: 78, symbolSize: 46, itemStyle: { borderColor: '#33b7ff' } },
            { name: '监控终端', x: 20, y: 96, symbolSize: 42, itemStyle: { borderColor: '#33b7ff' } }
          ],
          edges: [
            { source: '存储设备', target: '核心服务器' },
            { source: '安全网关', target: '备份服务器' },
            { source: '核心服务器', target: '核心交换机' },
            { source: '备份服务器', target: '核心交换机' },
            { source: '核心交换机', target: '接入交换机A' },
            { source: '核心交换机', target: '接入交换机B' },
            { source: '接入交换机A', target: '监控终端' }
          ],
          silent: true
        }],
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
      <div class="topology-chart">
        <div class="topology-header">
          <h4 class="panel-title">设备拓扑图</h4>
        </div>
        <div class="topology-container">
          <div class="topology-svg" ref={chartRef} />
        </div>
      </div>
    )
  }
})
