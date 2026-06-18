import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'

// 提供一个兜底组件，避免因为未导出默认组件导致路由初始化报错
export default defineComponent({
  name: 'SeetingRoot',
  setup() {
    return () => (
      <div class="seeting-root">
        正在跳转到设置...
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '设置',
  icon: 'seeting',
  order: 99,
  redirect: '/seeting/profile'
}
