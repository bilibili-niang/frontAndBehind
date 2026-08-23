/**
 * 控制面板组件
 */

import { defineComponent } from 'vue'
import { useInteractionStore } from '@/stores/car3d'
import type { ControlTabType } from '@/types/car3d'
import './ControlPanel.scss'

export default defineComponent({
  name: 'ControlPanel',
  setup() {
    const interactionStore = useInteractionStore()

    // 标签页配置
    const tabs: { key: ControlTabType; label: string; icon: string }[] = [
      { key: 'door', label: '车门', icon: '🚪' },
      { key: 'light', label: '灯光', icon: '💡' },
      { key: 'engine', label: '引擎', icon: '⚙️' },
      { key: 'airflow', label: '气流', icon: '💨' },
      { key: 'color', label: '配色', icon: '🎨' }
    ]

    // 切换标签
    const switchTab = (tab: ControlTabType) => {
      interactionStore.setActiveTab(tab)
    }

    return () => (
      <div class="control-panel">
        <div class="control-panel__tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              class={[
                'control-panel__tab',
                { 'control-panel__tab--active': interactionStore.activeTab === tab.key }
              ]}
              onClick={() => switchTab(tab.key)}
            >
              <span class="control-panel__tab-icon">{tab.icon}</span>
              <span class="control-panel__tab-label">{tab.label}</span>
            </button>
          ))}
        </div>

        <div class="control-panel__content">
          {interactionStore.activeTab === 'door' && (
            <div class="control-panel__section">
              <div class="control-panel__section-title">车门控制</div>
              <div class="control-panel__door-grid">
                {interactionStore.doors.map((door) => (
                  <button
                    key={door.id}
                    class={[
                      'control-panel__door-btn',
                      { 'control-panel__door-btn--open': door.state === 'open' },
                      { 'control-panel__door-btn--animating': door.state === 'opening' || door.state === 'closing' }
                    ]}
                    onClick={() => interactionStore.toggleDoor(door.id)}
                  >
                    <span class="control-panel__door-label">{door.label}</span>
                    <span class="control-panel__door-state">
                      {door.state === 'closed' ? '已关闭' : door.state === 'open' ? '已打开' : '动画中'}
                    </span>
                  </button>
                ))}
              </div>
              <div class="control-panel__door-actions">
                <button class="control-panel__action-btn" onClick={interactionStore.openAllDoors}>
                  全部打开
                </button>
                <button class="control-panel__action-btn" onClick={interactionStore.closeAllDoors}>
                  全部关闭
                </button>
              </div>
            </div>
          )}

          {interactionStore.activeTab === 'light' && (
            <div class="control-panel__section">
              <div class="control-panel__section-title">灯光控制</div>
              <div class="control-panel__light-list">
                {interactionStore.lights.map((light) => (
                  <div key={light.id} class="control-panel__light-item">
                    <span class="control-panel__light-label">{light.label}</span>
                    <button
                      class={[
                        'control-panel__light-toggle',
                        { 'control-panel__light-toggle--on': light.isOn }
                      ]}
                      onClick={() => interactionStore.toggleLight(light.id)}
                    >
                      {light.isOn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {interactionStore.activeTab === 'engine' && (
            <div class="control-panel__section">
              <div class="control-panel__section-title">引擎控制</div>
              <div class="control-panel__engine">
                <div class="control-panel__engine-status">
                  状态: {interactionStore.engineState === 'off' ? '已关闭' : 
                         interactionStore.engineState === 'starting' ? '启动中...' :
                         interactionStore.engineState === 'running' ? '运行中' : '关闭中...'}
                </div>
                {interactionStore.engineState === 'running' && (
                  <div class="control-panel__engine-rpm">
                    转速: {Math.round(interactionStore.rpm)} RPM
                  </div>
                )}
                <button
                  class="control-panel__engine-btn"
                  onClick={() => {
                    if (interactionStore.engineState === 'off') {
                      interactionStore.startEngine()
                    } else if (interactionStore.engineState === 'running') {
                      interactionStore.stopEngine()
                    }
                  }}
                >
                  {interactionStore.engineState === 'off' ? '启动引擎' : '关闭引擎'}
                </button>
              </div>
            </div>
          )}

          {interactionStore.activeTab === 'airflow' && (
            <div class="control-panel__section">
              <div class="control-panel__section-title">气流模拟</div>
              <div class="control-panel__airflow">
                <div class="control-panel__airflow-toggle">
                  <span>气流模拟</span>
                  <button
                    class={[
                      'control-panel__light-toggle',
                      { 'control-panel__light-toggle--on': interactionStore.airflow.enabled }
                    ]}
                    onClick={interactionStore.toggleAirflow}
                  >
                    {interactionStore.airflow.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {interactionStore.airflow.enabled && (
                  <>
                    <div class="control-panel__airflow-speed">
                      <span>风速: {interactionStore.airflow.windSpeed} km/h</span>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        value={interactionStore.airflow.windSpeed}
                        onInput={(e) => interactionStore.setWindSpeed(Number((e.target as HTMLInputElement).value))}
                      />
                    </div>
                    <div class="control-panel__airflow-density">
                      <span>粒子密度</span>
                      <div class="control-panel__density-options">
                        {(['low', 'medium', 'high'] as const).map((density) => (
                          <button
                            key={density}
                            class={[
                              'control-panel__density-btn',
                              { 'control-panel__density-btn--active': interactionStore.airflow.particleDensity === density }
                            ]}
                            onClick={() => interactionStore.setParticleDensity(density)}
                          >
                            {density === 'low' ? '低' : density === 'medium' ? '中' : '高'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {interactionStore.activeTab === 'color' && (
            <div class="control-panel__section">
              <div class="control-panel__section-title">配色定制</div>
              <div class="control-panel__color">
                <div class="control-panel__color-label">车身颜色</div>
                <div class="control-panel__color-grid">
                  {/* 颜色选择器将在ColorPicker组件中实现 */}
                  <div class="control-panel__color-placeholder">
                    请使用右侧配色选择器
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }
})
