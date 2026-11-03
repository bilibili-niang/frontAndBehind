/**
 * 配色选择器组件
 */

import { defineComponent } from 'vue'
import { useCarStore } from '@/stores/car3d'
import type { CarColor } from '@/types/car3d'
import './ColorPicker.scss'

export default defineComponent({
  name: 'ColorPicker',
  setup() {
    const carStore = useCarStore()

    // 选择颜色
    const selectColor = (color: CarColor) => {
      carStore.selectColor(color)
    }

    return () => (
      <div class="color-picker">
        <div class="color-picker__title">车身配色</div>

        {carStore.currentCar && (
          <div class="color-picker__colors">
            {carStore.currentCarColors.map((color) => (
              <button
                key={color.id}
                class={[
                  'color-picker__color',
                  { 'color-picker__color--active': carStore.selectedColor?.id === color.id }
                ]}
                onClick={() => selectColor(color)}
              >
                <div
                  class="color-picker__color-preview"
                  style={{ '--swatch-bg': color.hex }}
                />
                <div class="color-picker__color-info">
                  <div class="color-picker__color-name">{color.name}</div>
                  <div class="color-picker__color-type">
                    {color.type === 'metallic' ? '金属漆' :
                     color.type === 'matte' ? '哑光' :
                     color.type === 'pearl' ? '珠光' : '碳纤维'}
                  </div>
                </div>
                {color.priceModifier > 0 && (
                  <div class="color-picker__color-price">
                    +¥{color.priceModifier.toLocaleString()}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}

        {carStore.selectedColor && (
          <div class="color-picker__selected">
            <div class="color-picker__selected-label">当前选择</div>
            <div class="color-picker__selected-color">
              <div
                class="color-picker__selected-preview"
                style={{ '--swatch-bg': carStore.selectedColor.hex }}
              />
              <div class="color-picker__selected-name">
                {carStore.selectedColor.name}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }
})
