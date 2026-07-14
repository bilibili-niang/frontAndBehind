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
            <div class="loading-screen__logo-icon">🚗</div>
            <div class="loading-screen__logo-text">3D 汽车展示</div>
          </div>

          <div class="loading-screen__progress">
            <div class="loading-screen__progress-bar">
              <div
                class="loading-screen__progress-fill"
                style={{ width: `${sceneStore.loadingProgress}%` }}
              />
            </div>
            <div class="loading-screen__progress-text">
              {Math.round(sceneStore.loadingProgress)}%
            </div>
          </div>

          <div class="loading-screen__stage">{sceneStore.loadingStage}</div>

          <div class="loading-screen__tips">
            <div class="loading-screen__tip">💡 提示：您可以拖拽旋转模型，滚轮缩放</div>
          </div>
        </div>

        <div class="loading-screen__background">
          <div class="loading-screen__gradient" />
        </div>
      </div>
    )
  }
})
