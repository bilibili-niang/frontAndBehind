/**
 * 热点信息弹窗组件
 */

import { defineComponent } from 'vue'
import { useCarStore, useInteractionStore } from '@/stores/car3d'
import './HotspotPopup.scss'

export default defineComponent({
  name: 'HotspotPopup',
  setup() {
    const carStore = useCarStore()
    const interactionStore = useInteractionStore()

    // 获取当前激活的热点
    const getActiveHotspot = () => {
      if (!interactionStore.hotspotState.activeHotspotId || !carStore.currentCar) return null
      return carStore.currentCarHotspots.find(
        (h) => h.id === interactionStore.hotspotState.activeHotspotId
      )
    }

    // 关闭弹窗
    const handleClose = () => {
      interactionStore.deactivateHotspot()
    }

    // 获取分类标签
    const getCategoryLabel = (category: string) => {
      const labels: Record<string, string> = {
        exterior: '外观',
        power: '动力',
        safety: '安全',
        tech: '智能科技'
      }
      return labels[category] || category
    }

    // 获取分类颜色
    const getCategoryColor = (category: string) => {
      const colors: Record<string, string> = {
        exterior: '#00d4ff',
        power: '#ff6b6b',
        safety: '#51cf66',
        tech: '#ffd43b'
      }
      return colors[category] || '#00d4ff'
    }

    return () => {
      const hotspot = getActiveHotspot()
      if (!hotspot) return null

      return (
        <div class="hotspot-popup">
          <div class="hotspot-popup__header">
            <div
              class="hotspot-popup__category"
              style={{ background: getCategoryColor(hotspot.category) }}
            >
              {getCategoryLabel(hotspot.category)}
            </div>
            <button class="hotspot-popup__close" onClick={handleClose}>
              ✕
            </button>
          </div>

          <div class="hotspot-popup__content">
            <div class="hotspot-popup__icon">
              {hotspot.icon === 'Light' ? '💡' :
               hotspot.icon === 'WindPower' ? '💨' :
               hotspot.icon === 'Door' ? '🚪' :
               hotspot.icon === 'Radar' ? '📡' :
               hotspot.icon === 'TrendCharts' ? '📊' : 'ℹ️'}
            </div>
            <div class="hotspot-popup__info">
              <div class="hotspot-popup__title">{hotspot.title}</div>
              <div class="hotspot-popup__description">{hotspot.description}</div>
            </div>
          </div>
        </div>
      )
    }
  }
})
