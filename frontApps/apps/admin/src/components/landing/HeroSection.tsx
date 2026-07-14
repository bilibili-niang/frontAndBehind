import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { useLoginGuard } from '@pkg/core'
import { jumpCreateResume, jumpWelcome } from '@/router/jump'
import './HeroSection.scss'

/**
 * 3D汽车展示页面路由路径
 */
const CAR_3D_ROUTE = '/car3d'

export default defineComponent({
  name: 'HeroSection',
  setup() {
    const router = useRouter()
    const { requireLogin } = useLoginGuard()

    const goToWeather = () => {
      router.push('/weather')
    }

    const goToCar3D = () => {
      router.push(CAR_3D_ROUTE)
    }

    return () => (
      <section class="hero-section">
        <div class="hero-section__bg" />
        <div class="hero-section__content">
          <div class="hero-section__text" data-animate="fade-left" data-animate-delay="100">
            <h1 class="hero-section__title">打造专业简历，开启职场第一步</h1>
            <p class="hero-section__subtitle">
              丰富的简历模板库，拖拽式编辑，让你的简历脱颖而出
            </p>
            <div class="hero-section__actions">
              <Button
                type="primary"
                size="large"
                onClick={() => requireLogin(() => jumpCreateResume())}
              >
                开始制作简历
              </Button>
              <Button
                size="large"
                onClick={() => requireLogin(() => jumpWelcome())}
              >
                进入管理后台
              </Button>
              <Button
                size="large"
                onClick={goToWeather}
              >
                天气预报
              </Button>
              <Button
                size="large"
                onClick={goToCar3D}
              >
                3D汽车展示
              </Button>
            </div>
          </div>
          <div class="hero-section__visual" data-animate="fade-right" data-animate-delay="200">
            <div class="hero-section__placeholder">
              <span class="hero-section__placeholder-text">简历编辑器预览</span>
            </div>
          </div>
        </div>
      </section>
    )
  }
})
