/**
 * 3D汽车展示页面
 */

import { defineComponent, onMounted, onBeforeUnmount } from 'vue'
import { useCarStore, useSceneStore, useInteractionStore, useUiStore } from '@/stores/car3d'
import {
  ThreeCanvas,
  CarModel,
  EnvironmentMap,
  ParticleSystem,
  HotspotMarker
} from '@/components/car3d/three'
import {
  NavBar,
  ControlPanel,
  ColorPicker,
  SpecCard,
  EnvironmentSwitcher,
  ViewSelector,
  HotspotPopup,
  LoadingScreen
} from '@/components/car3d/ui'
import './index.scss'

export default defineComponent({
  name: 'Car3DView',
  setup() {
    const carStore = useCarStore()
    const sceneStore = useSceneStore()
    const interactionStore = useInteractionStore()
    const uiStore = useUiStore()

    // 初始化
    onMounted(async () => {
      sceneStore.resetLoading()
      await carStore.init()
      sceneStore.finishLoading()
      setTimeout(() => {
        uiStore.setShowLoading(false)
      }, 500)
    })

    // 键盘快捷键
    const handleKeydown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          uiStore.closeMobileDrawer()
          interactionStore.deactivateHotspot()
          break
        case 'f':
        case 'F':
          sceneStore.toggleFullscreen()
          break
        case 'r':
        case 'R':
          sceneStore.toggleAutoRotate()
          break
      }
    }

    onMounted(() => {
      window.addEventListener('keydown', handleKeydown)
    })

    onBeforeUnmount(() => {
      window.removeEventListener('keydown', handleKeydown)
    })

    return () => (
      <div class="car3d-view">
        {/* 加载页面 */}
        {uiStore.showLoading && <LoadingScreen />}

        {/* 导航栏 */}
        {uiStore.showNavBar && <NavBar />}

        {/* 3D画布 */}
        <div class="car3d-view__canvas">
          <ThreeCanvas>
            <CarModel />
            <EnvironmentMap />
            <ParticleSystem />
            <HotspotMarker />
          </ThreeCanvas>
        </div>

        {/* 环境切换器 */}
        <EnvironmentSwitcher />

        {/* 视角选择器 */}
        <ViewSelector />

        {/* 配色选择器 */}
        <ColorPicker />

        {/* 参数面板 */}
        {uiStore.isSpecPanelOpen && <SpecCard />}

        {/* 底部控制面板 */}
        {uiStore.showControlPanel && <ControlPanel />}

        {/* 热点弹窗 */}
        {interactionStore.hotspotState.activeHotspotId && <HotspotPopup />}

        {/* 右下角快捷按钮 */}
        <div class="car3d-view__shortcuts">
          <button
            class="car3d-view__shortcut"
            onClick={sceneStore.toggleAutoRotate}
            title="自动旋转 (R)"
          >
            {sceneStore.isAutoRotate ? '⏸️' : '🔄'}
          </button>
          <button
            class="car3d-view__shortcut"
            onClick={uiStore.toggleSpecPanel}
            title="技术参数"
          >
            📊
          </button>
          <button
            class="car3d-view__shortcut"
            onClick={sceneStore.toggleFullscreen}
            title="全屏 (F)"
          >
            ⛶
          </button>
        </div>

        {/* 车型切换 */}
        {carStore.carList.length > 1 && (
          <div class="car3d-view__car-list">
            {carStore.carList.map((car) => (
              <button
                key={car.id}
                class={[
                  'car3d-view__car-item',
                  { 'car3d-view__car-item--active': carStore.currentCar?.id === car.id }
                ]}
                onClick={() => carStore.selectCar(car.id)}
              >
                <span class="car3d-view__car-name">{car.name}</span>
                <span class="car3d-view__car-price">
                  ¥{(car.basePrice / 10000).toFixed(1)}万起
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
})

/** 路由元信息 */
export const routeMeta = {
  title: '3D汽车展示',
  order: 0,
  hideInMenu: false,
  purePage: true,
  icon: 'car',
  requiresAuth: false
}
