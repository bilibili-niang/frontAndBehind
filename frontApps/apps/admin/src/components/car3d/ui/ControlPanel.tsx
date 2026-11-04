/**
 * 控制面板组件 — 极简工具栏
 */

import { defineComponent, ref, type VNode } from 'vue'
import { useInteractionStore } from '@/store/car3d'
import type { ControlTabType } from '@/types/car3d'
import './ControlPanel.scss'

// SVG 图标组件
const DoorIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M13 4h3a2 2 0 0 1 2 2v14M2 4h3M2 4v16M2 4h3M13 4v16" />
  </svg>
)

const LightIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
  </svg>
)

const EngineIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </svg>
)

const AirflowIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2" />
  </svg>
)

const PaletteIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
    <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
    <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
    <circle cx="6.5" cy="12.5" r="0.5" fill="currentColor" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
  </svg>
)

export default defineComponent({
  name: 'ControlPanel',
  setup() {
    const interactionStore = useInteractionStore()
    const activeDropdown = ref<ControlTabType | null>(null)

    // Vue JSX 全局无 JSX namespace，返回节点类型用 Vue 本体的 VNode
    const tabs: { key: ControlTabType; label: string; icon: () => VNode }[] = [
      { key: 'door', label: '车门', icon: DoorIcon },
      { key: 'light', label: '灯光', icon: LightIcon },
      { key: 'engine', label: '引擎', icon: EngineIcon },
      { key: 'airflow', label: '气流', icon: AirflowIcon },
      { key: 'color', label: '配色', icon: PaletteIcon }
    ]

    const toggleDropdown = (tab: ControlTabType) => {
      if (activeDropdown.value === tab) {
        activeDropdown.value = null
        interactionStore.setActiveTab(tab)
      } else {
        activeDropdown.value = tab
        interactionStore.setActiveTab(tab)
      }
    }

    const closeDropdown = () => {
      activeDropdown.value = null
    }

    return () => (
      <div class="control-panel">
        {/* 浮动内容面板 */}
        {activeDropdown.value && (
          <div class="control-panel__dropdown" onClick={(e) => e.stopPropagation()}>
            {activeDropdown.value === 'door' && (
              <div>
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

            {activeDropdown.value === 'light' && (
              <div>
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

            {activeDropdown.value === 'engine' && (
              <div>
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

            {activeDropdown.value === 'airflow' && (
              <div>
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

            {activeDropdown.value === 'color' && (
              <div>
                <div class="control-panel__section-title">配色定制</div>
                <div class="control-panel__color">
                  <div class="control-panel__color-label">请使用右侧面板选择颜色</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 工具栏 */}
        <div class="control-panel__toolbar" onClick={closeDropdown}>
          {tabs.map((tab) => {
            const IconComponent = tab.icon
            return (
              <button
                key={tab.key}
                class={[
                  'control-panel__tab',
                  { 'control-panel__tab--active': activeDropdown.value === tab.key }
                ]}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleDropdown(tab.key)
                }}
              >
                <span class="control-panel__tab-icon">
                  <IconComponent />
                </span>
                <span class="control-panel__tab-label">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }
})
