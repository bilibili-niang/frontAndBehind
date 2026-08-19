import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

// 作为父级目录路由，默认重定向到该目录的首个子路由
export const routeMeta: RouteMeta = {
  title: '页面装修 - Fight4Beauty',
  description: '自定义页面布局、导航菜单、系统页面样式，打造个性化的用户界面。',
  keywords: ['页面装修', '自定义布局', '导航菜单', 'UI定制', 'Fight4Beauty'],
  // 留空字符串表示自动跳转到本目录排序最靠前的子路由
  redirect: '',
  icon: 'platte',
  permission: 'decorate:list'
}

// 提供一个兜底组件，避免因为未导出默认组件导致路由初始化报错
export default defineComponent({
  name: 'DecorationRoot',
  setup() {
    return () => (
      <div class="decoration-root-placeholder">
        正在跳转到装修页...
      </div>
    )
  }
})
