/**
 * 环境切换器组件
 */

import { defineComponent } from 'vue'
import { useSceneStore } from '@/stores/car3d'
import type { EnvironmentType } from '@/types/car3d'
import './EnvironmentSwitcher.scss'

export default defineComponent({
  name: 'EnvironmentSwitcher',
  setup() {
    const sceneStore = useSceneStore()

    // 环境配置
    const environments: { type: EnvironmentType; label: string; icon: string }[] = [
      { type: 'showroom', label: '展厅', icon: '🏛️' },
      { type: 'city-day', label: '城市白天', icon: '☀️' },
      { type: 'city-dusk', label: '城市黄昏', icon: '🌅' },
      { type: 'night', label: '夜景', icon: '🌙' },
      { type: 'track', label: '赛道', icon: '🏁' },
      { type: 'rain', label: '雨天', icon: '🌧️' },
      { type: 'snow', label: '雪地', icon: '❄️' }
    ]

    // 切换环境
    const switchEnvironment = (envType: EnvironmentType) => {
      sceneStore.setEnvironment(envType)
    }

    return () => (
      <div class="environment-switcher">
        <div class="environment-switcher__title">环境场景</div>
        <div class="environment-switcher__list">
          {environments.map((env) => (
            <button
              key={env.type}
              class={[
                'environment-switcher__item',
                { 'environment-switcher__item--active': sceneStore.environment === env.type }
              ]}
              onClick={() => switchEnvironment(env.type)}
            >
              <span class="environment-switcher__item-icon">{env.icon}</span>
              <span class="environment-switcher__item-label">{env.label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }
})
