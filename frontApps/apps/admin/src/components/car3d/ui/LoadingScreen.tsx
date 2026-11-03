/**
 * 加载页面组件
 */

import { defineComponent } from 'vue'
import { useSceneStore } from '@/stores/car3d'
import './LoadingScreen.scss'

export default defineComponent({
  name: 'LoadingScreen',
  setup() {
    const sceneStore = useSceneStore()

    return () => (
      <div class="loading-screen">
        <div class="loading-screen__content">
          <div class="loading-screen__logo">
            <svg class="loading-screen__logo-icon" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 17h14M5 17a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1l2-3h8l2 3h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2M5 17l-1 4h16l-1-4" />
              <circle cx="7.5" cy="14.5" r="1.5" />
              <circle cx="16.5" cy="14.5" r="1.5" />
            </svg>
            <div class="loading-screen__logo-text">3D 汽车展示</div>
          </div>

          <div class="loading-screen__progress">
            <div class="loading-screen__progress-bar">
              <div
                class="loading-screen__progress-fill"
                style={{ '--loading-progress': `${sceneStore.loadingProgress}%` }}
              />
            </div>
            <div class="loading-screen__progress-text">
              {Math.round(sceneStore.loadingProgress)}%
            </div>
          </div>

          <div class="loading-screen__stage">{sceneStore.loadingStage}</div>

          <div class="loading-screen__tips">
            <div class="loading-screen__tip">拖拽旋转模型，滚轮缩放</div>
          </div>
        </div>

        <div class="loading-screen__background">
          <div class="loading-screen__gradient" />
        </div>
      </div>
    )
  }
})
