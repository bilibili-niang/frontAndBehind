import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

const testEntries = [
  {
    path: '/test/resume',
    title: '简历模块',
    description: '简历相关功能测试（创建、编辑、模板切换）',
  },
  {
    path: '/test/api',
    title: 'API 接口',
    description: '后端接口联调与响应数据测试',
  },
  {
    path: '/test/components',
    title: 'UI 组件',
    description: 'ICE UI 组件库各组件展示与交互测试',
  },
  {
    path: '/test/hooks',
    title: 'Hooks',
    description: '组合式函数功能验证与使用示例',
  },
]

export default defineComponent({
  name: 'TestHub',
  setup() {
    const router = useRouter()

    const navigateTo = (path: string) => {
      router.push(path)
    }

    return () => (
      <div class="test-hub-page">
        <div class="test-hub-page__header">
          <h1 class="test-hub-page__title">测试中心</h1>
          <p class="test-hub-page__subtitle">
            仅开发环境可用 · 无需登录
          </p>
        </div>

        <div class="test-hub-page__grid">
          {testEntries.map((entry) => (
            <div
              key={entry.path}
              class="test-hub-page__card"
              onClick={() => navigateTo(entry.path)}
            >
              <h3 class="test-hub-page__card-title">{entry.title}</h3>
              <p class="test-hub-page__card-desc">{entry.description}</p>
              <span class="test-hub-page__card-arrow">→</span>
            </div>
          ))}
        </div>
      </div>
    )
  },
})

export const routeMeta: RouteMeta = {
  title: '开发测试中心 - Fight4Beauty',
  description: '内部开发测试页面，用于验证组件、接口、Hooks 等功能。',
  keywords: ['测试', '开发', 'Fight4Beauty'],
  hideInMenu: true,
  hideInProd: true,
  requiresAuth: false,
  purePage: true,
  order: 9999,
}
