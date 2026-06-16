import { computed, defineComponent } from 'vue'
import { Button, UserDropdown } from '@pkg/ui'
import { useAuthStore } from '@/store/auth'
import { LANDING_BRAND_NAME } from '@/constants'
import { openLoginModal, registerVisible, ensureRegisterModal } from '@/composables/authFlow'
import {
  jumpLanding,
  jumpMyResume,
  jumpSettingAccount,
  jumpWelcome,
  scrollToSection,
  scrollToTop
} from '@/router/jump'
import './LandingHeader.scss'

export default defineComponent({
  name: 'LandingHeader',
  setup() {
    const auth = useAuthStore()

    const userName = computed(() => {
      const info: any = auth.userInfo || {}
      return info.userName || info.nickname || info.name || '用户'
    })

    const avatar = computed(() => {
      const info: any = auth.userInfo || {}
      return info.avatar || null
    })

    const initials = computed(() => String(userName.value || 'U').slice(0, 1).toUpperCase())

    const onLogout = async () => {
      try {
        await auth.logout()
      } catch (e) {
        // ignore
      } finally {
        jumpLanding()
      }
    }

    const menuItems = computed(() => [
      { label: '我的简历', onClick: jumpMyResume },
      { label: '账号设置', onClick: jumpSettingAccount },
      { label: '进入管理后台', onClick: jumpWelcome },
      { label: '退出登录', onClick: onLogout, danger: true },
    ])

    return () => (
      <header class="landing-header">
        <div class="landing-header__inner">
          {/* Logo */}
          <div class="landing-header__logo" onClick={scrollToTop}>
            <span class="landing-header__logo-text">{LANDING_BRAND_NAME}</span>
          </div>

          {/* Nav */}
          <nav class="landing-header__nav">
            <button class="landing-header__nav-item" onClick={() => scrollToSection('features')}>
              功能介绍
            </button>
            <button class="landing-header__nav-item" onClick={() => scrollToSection('templates')}>
              模板展示
            </button>
            <button class="landing-header__nav-item" onClick={() => scrollToSection('about')}>
              关于我们
            </button>
          </nav>

          {/* User area */}
          <div class="landing-header__user">
            {auth.isLogin ? (
              <UserDropdown
                userName={userName.value}
                avatar={avatar.value}
                initials={initials.value}
                menuItems={menuItems.value}
              />
            ) : (
              <div class="landing-header__auth">
                <Button variant="text" onClick={() => openLoginModal()}>
                  登录
                </Button>
                <Button
                  type="primary"
                  onClick={() => {
                    registerVisible.value = true
                    ensureRegisterModal()?.open()
                  }}
                >
                  注册
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>
    )
  }
})
