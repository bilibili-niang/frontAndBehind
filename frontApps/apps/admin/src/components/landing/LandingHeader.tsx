import { computed, defineComponent, ref, Transition } from 'vue'
import { Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import AppUserDropdown from '../appUserDropdown'
import { LANDING_BRAND_NAME, NAV_CONFIG, navRoutePrefix, type NavItem } from '@/constants'
import { openLoginModal, registerVisible, ensureRegisterModal } from '@/composables/authFlow'
import { useLoginGuard } from '@/composables/useLoginGuard'
import { useUserDropdown } from '@/composables/useUserDropdown'
import ThemeColorPicker from '@/components/themeColorPicker'
import ThemeToggle from '@/components/themeToggle'
import { RoutePath, scrollToTop } from '@/router/jump'
import './LandingHeader.scss'

export default defineComponent({
  name: 'LandingHeader',
  props: {
    // 登录页等场景隐藏「登录/注册」入口，避免与当前页面功能重复
    hideAuthActions: { type: Boolean, default: false }
  },
  setup(props) {
    const router = useRouter()
    const { auth } = useUserDropdown()
    const { requireLogin } = useLoginGuard()
    const mobileMenuOpen = ref(false)

    const currentPath = computed(() => router.currentRoute.value.path)

    const visibleItems = NAV_CONFIG.filter((item) => item.visible !== false)
    const mainItems = visibleItems.filter((item) => item.group === 'main')
    const toolItems = visibleItems.filter((item) => item.group === 'tool')

    // 当前页高亮: 按路由首段前缀匹配(/share/detail 也点亮网盘分享项)
    const isItemActive = (item: NavItem) => {
      return currentPath.value.startsWith(navRoutePrefix(item.path))
    }

    // header 主题皮肤: 仅精确命中配置路径时生效, 与高亮的前缀匹配区分
    const headerSkin = computed(() =>
      visibleItems.find((item) => item.path === currentPath.value)?.headerSkin
    )

    const handleNavClick = (item: NavItem) => {
      // 标记 requiresLogin 的项:未登录先弹登录弹窗,登录成功后再跳转,避免落进登录页
      if (item.requiresLogin) {
        requireLogin(() => router.push(item.path))
      } else {
        router.push(item.path)
      }
      mobileMenuOpen.value = false
    }

    const goToLanding = () => {
      if (currentPath.value === RoutePath.LANDING) {
        scrollToTop()
      } else {
        router.push(RoutePath.LANDING)
      }
      mobileMenuOpen.value = false
    }

    const renderNavItem = (item: NavItem) => (
      <button
        key={item.key}
        class={['landing-header__nav-item', { 'is-active': isItemActive(item) }]}
        onClick={() => handleNavClick(item)}
      >
        {item.label}
      </button>
    )

    const renderMobileMenuItem = (item: NavItem) => (
      <button
        key={item.key}
        class="landing-header__mobile-menu-item"
        onClick={() => handleNavClick(item)}
      >
        {item.label}
      </button>
    )

    return () => (
      <header class={{
        'landing-header': true,
        'landing-header--share': headerSkin.value === 'share',
      }}>
        <div class="landing-header__inner">
          {/* Logo */}
          <div class="landing-header__logo" onClick={goToLanding}>
            <span class="landing-header__logo-text">{LANDING_BRAND_NAME}</span>
          </div>

          {/* Nav */}
          <nav class="landing-header__nav">
            {mainItems.map(renderNavItem)}

            {/* 工具下拉 */}
            <div class="landing-header__dropdown">
              <button
                class={['landing-header__nav-item', { 'is-active': toolItems.some(isItemActive) }]}
              >
                工具
                <span class="landing-header__dropdown-caret">▾</span>
              </button>
              <div class="landing-header__dropdown-panel">
                {toolItems.map((item) => (
                  <button
                    key={item.key}
                    class={['landing-header__dropdown-item', { 'is-active': isItemActive(item) }]}
                    onClick={() => handleNavClick(item)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </nav>

          {/* User area */}
          <div class="landing-header__user">
            <AppUserDropdown />
            {!auth.isLogin && !props.hideAuthActions && (
              <div class="landing-header__guest-actions">
                <ThemeToggle />
                <ThemeColorPicker />
                <div class="landing-header__auth">
                  <Button variant="text" onClick={() => openLoginModal()}>
                    登录
                  </Button>
                  <Button
                    type="primary"
                    onClick={() => {
                      registerVisible.value = true
                      ensureRegisterModal()
                    }}
                  >
                    注册
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            class="landing-header__mobile-toggle"
            onClick={() => mobileMenuOpen.value = !mobileMenuOpen.value}
            aria-label="菜单"
          >
            <span class={`landing-header__hamburger ${mobileMenuOpen.value ? 'is-active' : ''}`} />
          </button>
        </div>

        {/* Mobile menu overlay（Transition 驱动进出场，避免瞬现瞬消失） */}
        <Transition name="landing-menu">
          {mobileMenuOpen.value && (
            <div class="landing-header__mobile-menu" onClick={() => mobileMenuOpen.value = false}>
              <div class="landing-header__mobile-menu-inner" onClick={(e) => e.stopPropagation()}>
                {mainItems.map(renderMobileMenuItem)}
                <div class="landing-header__mobile-menu-group-title">工具</div>
                {toolItems.map(renderMobileMenuItem)}
              </div>
            </div>
          )}
        </Transition>
      </header>
    )
  }
})
