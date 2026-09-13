import './style.scss'
import { computed, defineComponent, h, KeepAlive, ref, Transition, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { menuTree } from '@/router/auto'
import { Button, Icon } from '@pkg/ui'
import { ROUTE_META_PURE_INTERFACE } from '@pkg/core'
import AppUserDropdown from '../../components/appUserDropdown'
import SidebarMenu from '../../components/sidebarMenu'
import { renderHeader as RenderHeader } from '@pkg/decoration'

export default defineComponent({
    name: 'MainLayout',
    setup() {
      const route = useRoute()
      const r = useRouter()
      const expanded = ref<Record<string, boolean>>({})
      const pureInterface = computed(() => {
        const val = (route.meta as any)?.[ROUTE_META_PURE_INTERFACE]
        return typeof val === 'boolean' ? val : false
      })
      // 页面独占：仅渲染 RouterView，不显示侧边栏与顶部栏
      const pageOnly = computed(() => {
        const metaVal = (route.meta as any)?.purePage
        const queryVal = route.query?.pageOnly === 'true'
        return Boolean(metaVal) || queryVal
      })

      // 进入包含当前子路由的分组时，记录展开状态为 true，后续不随路由切换自动收起
      const ensureActiveGroupExpanded = () => {
        const activeGroup = menuTree.find(g => g.children?.some((c: any) => c.path === route.path))
        if (activeGroup) {
          const key = activeGroup.path || activeGroup.title
          if (expanded.value[key] === undefined) {
            expanded.value[key] = true
          }
        }
      }
      ensureActiveGroupExpanded()
      watch(() => route.path, () => {
        ensureActiveGroupExpanded()
      })

      return () => (
        <>
          {pageOnly.value ? (
            <div class="main-layout__page-only">
              <RouterView
                v-slots={{
                  default: ({ Component, route }: any) => (
                    <Transition name="view-fade" mode="out-in" duration={{ enter: 200, leave: 250 }}>
                      {/**
                        异步路由组件在加载完成前会渲染 placeholder(非 element 根),
                        外层包一个稳定的 div + :key=route.fullPath,
                        既能消除 [Vue warn] non-element root node,又不影响过渡动画
                      */}
                      <div
                        key={route?.fullPath}
                        class={[
                          'view-transition-wrapper',
                          route?.meta?.purePage ? 'view-transition-wrapper--pure-page' : 'ice-surface-card'
                        ]}
                      >
                        {route?.meta?.keepAlive ? (
                          <KeepAlive>{h(Component)}</KeepAlive>
                        ) : (
                          h(Component)
                        )}
                      </div>
                    </Transition>
                  )
                }}
              />
            </div>
          ) : (
            <div class={{ 'main-layout': true, 'no-sidebar': pureInterface.value }}>
              {!pureInterface.value ? <SidebarMenu/> : null}
              <section class={{
                'main-content': true,
                'main-content-full-width': pureInterface.value,
              }}>
                {/* 顶部工具栏 */}
                <div class={{
                  'main-topbar': true,
                  'ice-surface-card': true,
                  'main-topbar-pure-background': pureInterface.value
                }}>
                  <div class="main-topbar__inner">
                    {pureInterface.value && (
                      <Button
                        type="primary"
                        class="header-back-btn"
                        onClick={() => {
                          r.back()
                        }}
                        icon={<Icon name="back-one"/>}
                      >
                        返回
                      </Button>
                    )}

                    <div class={{
                      'topbar-spacer': true
                    }}/>
                    {pureInterface.value ? <RenderHeader/>
                      :
                      <div class="topbar-user-actions">
                        <AppUserDropdown />
                      </div>
                    }
                  </div>
                </div>

                <div class="bottom-content">
                  <RouterView
                    v-slots={{
                      default: ({ Component, route }: any) => {
                        if (!Component) return null
                        const isRouterView = Component.type.name === 'RouterView' || Component.type === RouterView
                        if (isRouterView) {
                          return h(Component)
                        }
                        return (
                          <Transition name="view-fade" mode="out-in" duration={{ enter: 200, leave: 250 }}>
                            {/**
                              异步路由组件在加载完成前会渲染 placeholder(非 element 根),
                              外层包一个稳定的 div + :key=route.fullPath,
                              既能消除 [Vue warn] non-element root node,又不影响过渡动画
                            */}
                            <div key={route?.fullPath} class="view-transition-wrapper ice-surface-card">
                              {route?.meta?.keepAlive ? (
                                <KeepAlive>{h(Component)}</KeepAlive>
                              ) : (
                                h(Component)
                              )}
                            </div>
                          </Transition>
                        )
                      }
                    }}
                  />
                </div>
              </section>
            </div>
          )}
        </>
      )
    }
  }
)