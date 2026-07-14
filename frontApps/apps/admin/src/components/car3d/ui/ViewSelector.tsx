/**
 * 视角选择器组件
 */

import { defineComponent } from 'vue'
import { useSceneStore } from '@/stores/car3d'
import type { CameraViewType } from '@/types/car3d'
import './ViewSelector.scss'

export default defineComponent({
  name: 'ViewSelector',
  setup() {
    const sceneStore = useSceneStore()

    // 视角配置
    const views: { type: CameraViewType; label: string; icon: string }[] = [
      { type: 'default', label: '默认', icon: '🔄' },
      { type: 'driver', label: '驾驶位', icon: '🪑' },
      { type: 'engine', label: '引擎舱', icon: '⚙️' },
      { type: 'undercarriage', label: '底盘', icon: '🔧' },
      { type: 'exploded', label: '爆炸图', icon: '💥' },
      { type: 'driving', label: '行驶', icon: '🏎️' }
    ]

    // 切换视角
    const switchView = (viewType: CameraViewType) => {
      sceneStore.setCameraView(viewType)
    }

    return () => (
      <div class="view-selector">
        <div class="view-selector__title">视角切换</div>
        <div class="view-selector__list">
          {views.map((view) => (
            <button
              key={view.type}
              class={[
                'view-selector__item',
                { 'view-selector__item--active': sceneStore.cameraView === view.type }
              ]}
              onClick={() => switchView(view.type)}
            >
              <span class="view-selector__item-icon">{view.icon}</span>
              <span class="view-selector__item-label">{view.label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }
})
