import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'

// 提供一个兜底组件，避免因为未导出默认组件导致路由初始化报错
export default defineComponent({
  name: 'SettingRoot',
  setup() {
    return () => (
      <div class="setting-root">
        正在跳转到设置...
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '系统设置 - Fight4Beauty',
  description: '管理你的账号信息、安全设置、偏好配置等，个性化你的 Fight4Beauty 使用体验。',
  keywords: ['系统设置', '账号设置', '偏好配置', 'Fight4Beauty'],
  // 保留 icon 名 'seeting'：与 packages/ui icon 库 SVG symbol ID 保持一致（icon-seeting）
  // TODO: 重构 icon 库时统一改为 'setting'
  icon: 'seeting',
  order: 99,
  redirect: '/setting/profile'
}
