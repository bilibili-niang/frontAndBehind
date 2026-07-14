/**
 * 导航栏组件
 */

import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import { useCarStore, useSceneStore } from '@/stores/car3d'
import './NavBar.scss'

export default defineComponent({
  name: 'NavBar',
  setup() {
    const router = useRouter()
    const carStore = useCarStore()
    const sceneStore = useSceneStore()

    // 返回首页
    const goBack = () => {
      router.push('/landing')
    }

    // 切换全屏
    const toggleFullscreen = () => {
      sceneStore.toggleFullscreen()
      if (document.fullscreenElement) {
        document.exitFullscreen()
      } else {
        document.documentElement.requestFullscreen()
      }
    }

    return () => (
      <div class="car3d-nav">
        <div class="car3d-nav__left">
          <button class="car3d-nav__back" onClick={goBack}>
            <span class="car3d-nav__back-icon">←</span>
            <span class="car3d-nav__back-text">返回</span>
          </button>

          {carStore.currentCar && (
            <div class="car3d-nav__car-info">
              <div class="car3d-nav__car-name">{carStore.currentCar.name}</div>
              <div class="car3d-nav__car-brand">{carStore.currentCar.brand}</div>
            </div>
          )}
        </div>

        <div class="car3d-nav__center">
          <div class="car3d-nav__logo">3D 汽车展示</div>
        </div>

        <div class="car3d-nav__right">
          <button class="car3d-nav__action" onClick={toggleFullscreen}>
            <span class="car3d-nav__action-icon">⛶</span>
          </button>
        </div>
      </div>
    )
  }
})
