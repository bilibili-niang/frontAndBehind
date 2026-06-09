import { defineComponent } from 'vue'
import './index.scss'

export default defineComponent({
  name: 'WorkOrderList',
  setup() {
    const orders = [
      { id: 'WO-001', title: '核心路由器维护', status: '处理中', level: 'processing' },
      { id: 'WO-002', title: '存储扩容申请', status: '待处理', level: 'pending' },
      { id: 'WO-003', title: '网络优化调整', status: '已完成', level: 'done' }
    ]

    return () => (
      <div class="work-order-list">
        <div class="work-order-list-header">
          <h4 class="panel-title">最近工单</h4>
        </div>
        <div class="work-order-list-container">
          {orders.map(order => (
            <div key={order.id} class={`work-order-item is-${order.level}`}>
              <div class="work-order-content">
                <div class="work-order-id">{order.id}</div>
                <div class="work-order-title">{order.title}</div>
              </div>
              <span class="work-order-status">{order.status}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
})
