import { computed, defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import AppUserDropdown from '../appUserDropdown'
import { LANDING_BRAND_NAME } from '@/constants'
import { openLoginModal, registerVisible, ensureRegisterModal } from '@/composables/authFlow'
import { useUserDropdown } from '@/composables/useUserDropdown'
import ThemeColorPicker from '@/components/themeColorPicker'
import ThemeToggle from '@/components/themeToggle'
import { RoutePath, scrollToSection, scrollToTop } from '@/router/jump'
import './LandingHeader.scss'

export default defineComponent({
  name: 'LandingHeader',
  setup() {
    const router = useRouter()
    const { auth } = useUserDropdown()

    const goToWeather = () => {
      router.push('/weather')
    }

    const goToCar3D = () => {
      router.push('/car3d')
    }

    const goToHoliday = () => {
      router.push('/holiday')
    }

    const goToShare = () => {
      router.push('/share/home')
    }

    const goToLanding = () => {
      if (router.currentRoute.value.path === RoutePath.LANDING) {
        scrollToTop()
      } else {
        router.push(RoutePath.LANDING)
      }
    }

    // 仅在落地页展示锚点导航; 其它页面这些区块不存在, 点击无意义
    const isLanding = computed(() => router.currentRoute.value.path === RoutePath.LANDING)
    const isShareHome = computed(() => router.currentRoute.value.path === '/share/home')

    return () => (
      <header class={{
        'landing-header': true,
        'landing-header--share': isShareHome.value,
      }}>
        <div class="landing-header__inner">
          {/* Logo */}
          <div class="landing-header__logo" onClick={goToLanding}>
            <span class="landing-header__logo-text">{LANDING_BRAND_NAME}</span>
          </div>

          {/* Nav */}
          <nav class="landing-header__nav">
            {isLanding.value && (
              <>
                <button class="landing-header__nav-item" onClick={() => scrollToSection('features')}>
                  功能介绍
                </button>
                <button class="landing-header__nav-item" onClick={() => scrollToSection('templates')}>
                  模板展示
                </button>
                <button class="landing-header__nav-item" onClick={() => scrollToSection('about')}>
                  关于我们
                </button>
              </>
            )}
            <button class="landing-header__nav-item" onClick={goToWeather}>
              天气预报
            </button>
            <button class="landing-header__nav-item" onClick={goToHoliday}>
              节假日计算
            </button>
            <button class="landing-header__nav-item" onClick={goToShare}>
              网盘分享
            </button>
            {/* <button class="landing-header__nav-item" onClick={goToCar3D}>
              3D汽车展示
            </button> */}
          </nav>

          {/* User area */}
          <div class="landing-header__user">
            <AppUserDropdown />
            {!auth.isLogin && (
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
        </div>
      </header>
    )
  }
})
