import { defineComponent } from 'vue'
import type { AlarmItem } from '../../types'
import './index.scss'

export default defineComponent({
  name: 'AlarmList',
  setup() {
    const alarms: AlarmItem[] = [
      {
        id: '1',
        title: '核心交换机CPU使用率过高',
        description: 'CPU使用率超过85%，请检查',
        level: 'high',
        time: '10分钟前'
      },
      {
        id: '2',
        title: '服务器3内存不足',
        description: '剩余内存低于10%',
        level: 'medium',
        time: '25分钟前'
      },
      {
        id: '3',
        title: '网络延迟异常',
        description: '检测到网络延迟超过200ms',
        level: 'low',
        time: '1小时前'
      },
      {
        id: '4',
        title: '磁盘空间不足',
        description: '磁盘使用率超过90%',
        level: 'high',
        time: '2小时前'
      }
    ]

    return () => (
      <div class="alarm-list">
        <div class="alarm-list-header">
          <h4 class="panel-title">最近告警</h4>
          <span class="alarm-count">{alarms.length}条</span>
        </div>
        <div class="alarm-list-container">
          {alarms.map((alarm) => {
            const levelClass = alarm.level === 'high' ? 'is-high' : alarm.level === 'medium' ? 'is-medium' : 'is-low'
            return (
              <div key={alarm.id} class={`alarm-item ${levelClass}`}>
                <div class="alarm-content">
                  <div class="alarm-title-row">
                    <span class="alarm-title">{alarm.title}</span>
                    <span class="alarm-level">
                      {alarm.level === 'high' ? '严重' : alarm.level === 'medium' ? '警告' : '提示'}
                    </span>
                  </div>
                  <p class="alarm-description">{alarm.description}</p>
                  <span class="alarm-time">{alarm.time}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }
})
