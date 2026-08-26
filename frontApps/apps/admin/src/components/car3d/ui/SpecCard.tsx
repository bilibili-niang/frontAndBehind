/**
 * 参数卡片组件
 */

import { defineComponent, ref } from 'vue'
import { useCarStore, useUiStore } from '@/stores/car3d'
import './SpecCard.scss'

export default defineComponent({
  name: 'SpecCard',
  setup() {
    const carStore = useCarStore()
    const uiStore = useUiStore()

    // 展开状态
    const expandedSections = ref<Set<string>>(new Set(['dimensions']))

    // 切换展开
    const toggleSection = (section: string) => {
      if (expandedSections.value.has(section)) {
        expandedSections.value.delete(section)
      } else {
        expandedSections.value.add(section)
      }
    }

    return () => (
      <div class="spec-card">
        <div class="spec-card__header">
          <div class="spec-card__title">技术参数</div>
          <button class="spec-card__close" onClick={uiStore.toggleSpecPanel}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {carStore.currentCarSpecs && (
          <div class="spec-card__content">
            {/* 尺寸参数 */}
            <div class="spec-card__section">
              <button
                class="spec-card__section-header"
                onClick={() => toggleSection('dimensions')}
              >
                <span>尺寸参数</span>
                <span class="spec-card__expand-icon">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
              </button>
              {expandedSections.value.has('dimensions') && (
                <div class="spec-card__section-content">
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">长×宽×高</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.dimensions.length}×
                      {carStore.currentCarSpecs.dimensions.width}×
                      {carStore.currentCarSpecs.dimensions.height} mm
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">轴距</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.dimensions.wheelbase} mm
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">整备质量</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.dimensions.curbWeight} kg
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 性能参数 */}
            <div class="spec-card__section">
              <button
                class="spec-card__section-header"
                onClick={() => toggleSection('performance')}
              >
                <span>性能参数</span>
                <span class="spec-card__expand-icon">
                  {expandedSections.value.has('performance') ? '▼' : '▶'}
                </span>
              </button>
              {expandedSections.value.has('performance') && (
                <div class="spec-card__section-content">
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">动力系统</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.performance.engine}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">最大功率</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.performance.power}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">最大扭矩</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.performance.torque}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">0-100km/h</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.performance.acceleration}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">最高时速</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.performance.topSpeed}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">风阻系数</span>
                    <span class="spec-card__item-value">
                      Cd {carStore.currentCarSpecs.performance.dragCoefficient}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 电池参数（电动车） */}
            {carStore.currentCarSpecs.battery && (
              <div class="spec-card__section">
                <button
                  class="spec-card__section-header"
                  onClick={() => toggleSection('battery')}
                >
                  <span>电池参数</span>
                  <span class="spec-card__expand-icon">
                    {expandedSections.value.has('battery') ? '▼' : '▶'}
                  </span>
                </button>
                {expandedSections.value.has('battery') && (
                  <div class="spec-card__section-content">
                    <div class="spec-card__item">
                      <span class="spec-card__item-label">电池容量</span>
                      <span class="spec-card__item-value">
                        {carStore.currentCarSpecs.battery.capacity}
                      </span>
                    </div>
                    <div class="spec-card__item">
                      <span class="spec-card__item-label">续航里程</span>
                      <span class="spec-card__item-value">
                        {carStore.currentCarSpecs.battery.range}
                      </span>
                    </div>
                    <div class="spec-card__item">
                      <span class="spec-card__item-label">快充时间</span>
                      <span class="spec-card__item-value">
                        {carStore.currentCarSpecs.battery.chargeTime}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 内饰配置 */}
            <div class="spec-card__section">
              <button
                class="spec-card__section-header"
                onClick={() => toggleSection('interior')}
              >
                <span>内饰配置</span>
                <span class="spec-card__expand-icon">
                  {expandedSections.value.has('interior') ? '▼' : '▶'}
                </span>
              </button>
              {expandedSections.value.has('interior') && (
                <div class="spec-card__section-content">
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">座椅</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.interior.seats}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">音响</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.interior.audio}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">屏幕</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.interior.screen}
                    </span>
                  </div>
                  <div class="spec-card__item">
                    <span class="spec-card__item-label">智能助手</span>
                    <span class="spec-card__item-value">
                      {carStore.currentCarSpecs.interior.assistant}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }
})
