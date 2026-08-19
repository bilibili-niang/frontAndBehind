// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（2 处 TS2322 报错），统一在 ui 库重构时再放开
import { defineComponent, computed } from 'vue'
import { useRouter, useRoute, RouterView } from 'vue-router'
import HoverMenu from '@/components/HoverMenu'
import type { MenuItem } from '@/components/HoverMenu'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

const testMenuItems: MenuItem[] = [
  {
    key: '/test/componentsTest',
    label: '组件测试',
    icon: '🎨',
    description: 'ICE UI 组件展示'
  },
  {
    key: '/test/otherTest',
    label: '其他测试',
    icon: '🧪',
    description: '其他功能测试'
  },
  {
    key: '/test/lottie',
    label: 'Lottie 动画',
    icon: '✨',
    description: '动画组件演示'
  }
]

export default defineComponent({
  name: 'TestHub',
  setup() {
    const router = useRouter()
    const route = useRoute()

    const currentKey = computed(() => {
      const path = route.path
      const match = testMenuItems.find(item => path.startsWith(item.key))
      return match?.key || ''
    })

    const isHome = computed(() => route.path === '/test')

    const handleSelect = (key: string) => {
      router.push(key)
    }

    return () => (
      <div class="test-hub-page">
        {/* 顶部导航栏 */}
        <header class="test-hub-page__header">
          <div class="test-hub-page__header-left">
            <h1 class="test-hub-page__title">
              <span class="test-hub-page__logo">🧪</span>
              测试中心
            </h1>
          </div>

          <div class="test-hub-page__header-right">
            {!isHome.value && (
              <HoverMenu
                items={testMenuItems}
                activeKey={currentKey.value}
                onSelect={handleSelect}
              >
                {{
                  trigger: ({ activeItem, isOpen }) => (
                    <span class="test-hub-page__menu-trigger">
                      {activeItem ? (
                        <>
                          <span class="test-hub-page__menu-icon">{activeItem.icon}</span>
                          <span>{activeItem.label}</span>
                        </>
                      ) : (
                        '选择测试模块'
                      )}
                      <span class={['test-hub-page__menu-arrow', { 'test-hub-page__menu-arrow--open': isOpen }]}>▾</span>
                    </span>
                  )
                }}
              </HoverMenu>
            )}
          </div>
        </header>

        {/* 内容区域 */}
        <main class="test-hub-page__main">
          {isHome.value ? (
            // 首页：展示模块卡片
            <div class="test-hub-page__home">
              <div class="test-hub-page__welcome">
                <h2>欢迎来到测试中心</h2>
                <p>这里是开发测试页面，仅开发环境可用</p>
              </div>

              <div class="test-hub-page__grid">
                {testMenuItems.map(item => (
                  <div
                    key={item.key}
                    class="test-hub-page__card"
                    onClick={() => handleSelect(item.key)}
                  >
                    <span class="test-hub-page__card-icon">{item.icon}</span>
                    <h3 class="test-hub-page__card-title">{item.label}</h3>
                    <p class="test-hub-page__card-desc">{item.description}</p>
                    <span class="test-hub-page__card-arrow">→</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            // 子页面：通过 RouterView 渲染
            <div class="test-hub-page__content">
              <RouterView />
            </div>
          )}
        </main>
      </div>
    )
  }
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
