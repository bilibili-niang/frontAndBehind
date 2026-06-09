import { defineComponent } from 'vue'
import { DashboardOutlined } from '@ant-design/icons-vue'
import type { ProgressData } from '../../types'
import './index.scss'

export default defineComponent({
  name: 'ProgressList',
  setup() {
    const data: ProgressData[] = [
      { label: 'CPU使用率', value: 68, color: '#52c41a' },
      { label: '内存使用率', value: 82, color: '#faad14' },
      { label: '磁盘使用率', value: 45, color: '#52c41a' },
      { label: '网络带宽', value: 91, color: '#f5222d' },
    ]

    return () => (
      <div class="progress-list">
        <div class="progress-list-header">
          <h4 class="panel-title">系统资源监控</h4>
        </div>
        <div class="progress-list-container">
          {data.map((item, index) => (
            <div key={index} class={`progress-item progress-item-${index + 1}`}>
              <div class="progress-label">
                <span class="label-name">{item.label}</span>
                <span class={`label-value label-value-${index + 1}`}>{item.value}%</span>
              </div>
              <div class="progress-bar-bg">
                <div class="progress-bar-fill" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }
})
