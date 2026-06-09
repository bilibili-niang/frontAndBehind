import { defineComponent, ref, shallowRef, computed } from 'vue'
import { Tag } from '@pkg/ui'
import { useRouter } from 'vue-router'
import './index.scss'

type LevelKey = 'l1' | 'l2' | 'l3' | 'l4'

interface LevelItem {
  key: LevelKey
  title: string
  badge: string
  tone: 'success' | 'processing' | 'warning' | 'default'
}

const LEVELS: LevelItem[] = [
  { key: 'l1', title: 'L1 布局还原', badge: '95%+', tone: 'success' },
  { key: 'l2', title: 'L2 样式还原', badge: '90%+', tone: 'processing' },
  { key: 'l3', title: 'L3 组件还原', badge: '85%+', tone: 'warning' },
  { key: 'l4', title: 'L4 交互还原', badge: '40%-60%', tone: 'default' }
]

export default defineComponent({
  name: 'RestorationLevelDemo',
  setup() {
    const router = useRouter()
    const activeKey = ref<LevelKey>('l1')
    // 使用 shallowRef 避免嵌套对象的深层响应式追踪，减少不必要的重新渲染
    const state = shallowRef({
      l1: { kpiIndex: 0, navIndex: 0, rowIndex: 0, filterIndex: 0 },
      l2: { swatchIndex: 0, badgeIndex: 0, tokenIndex: 0, densityIndex: 0 },
      l3: { flowIndex: 0, componentIndex: 0, propIndex: 0 },
      l4: { buttonIndex: 0, tabIndex: 0, dotIndex: 0, modalOpen: false }
    })

    const l1Kpis = [
      { label: '设备总数', value: '148' },
      { label: '在线设备', value: '142' },
      { label: '活跃告警', value: '8' }
    ]

    const l1Filters = ['全部', '运行中', '异常中', '已关闭']
    const l1Rows = ['设备 A', '设备 B', '设备 C']
    const l1ChartSets = [
      [38, 62, 50, 80, 54],
      [24, 48, 68, 56, 44],
      [18, 40, 52, 76, 60],
      [12, 26, 20, 34, 18]
    ]

    const l2Themes = ['blue', 'green', 'amber', 'red'] as const
    const l2ThemeLabels = ['蓝色', '绿色', '橙色', '红色']
    const l2DensityLabels = ['紧凑', '标准', '宽松']

    const l3Components = [
      { title: 'StatCard', desc: '标题 / 数值 / 图标', props: ['title', 'value', 'trend'] },
      { title: 'LineChart', desc: '数据 / 趋势 / X 轴', props: ['series', 'xAxis', 'color'] },
      { title: 'BarChart', desc: '分类 / 进度 / 排序', props: ['items', 'sort', 'highlight'] }
    ]

    const l4Buttons = ['待处理', '处理中', '已完成']
    const l4Tabs = ['概览', '详情', '设置']
    const l4Steps = ['发起', '审核', '处理', '完成']

    const goBack = () => router.push('/dev')

    const renderPreview = (item: LevelItem) => {
      if (item.key === 'l1') {
        return (
          <div class="preview preview-layout">
            <div class="preview-bar">
              <span class="preview-bar-title">资产管理看板</span>
              <span class="preview-bar-meta">2026/05/21</span>
            </div>
            <div class="preview-kpis">
              {l1Kpis.map((item, index) => (
                <button
                  class={['preview-kpi', { active: state.value.l1.kpiIndex === index }]}
                  onClick={() => { state.value.l1.kpiIndex = index }}
                >
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </button>
              ))}
            </div>
            <div class="preview-grid">
              <div class="preview-sidebar">
                {['总览', '监测', '告警', '设置'].map((text, index) => (
                  <button
                    class={['preview-nav-item', { active: state.value.l1.navIndex === index }]}
                    onClick={() => { state.value.l1.navIndex = index }}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <div class="preview-column">
                <div class="preview-filter-bar">
                  {l1Filters.map((text, index) => (
                    <button
                      class={['preview-filter-chip', { active: state.value.l1.filterIndex === index }]}
                      onClick={() => { state.value.l1.filterIndex = index }}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <div class="preview-chart">
                  {(l1ChartSets[state.value.l1.filterIndex] || l1ChartSets[0]).map((height, index) => (
                    <button
                      class={['preview-chart-bar', `h-${height}`, { active: state.value.l1.navIndex === index || state.value.l1.kpiIndex === index }]}
                      onClick={() => { state.value.l1.navIndex = index }}
                    />
                  ))}
                </div>
                <div class="preview-table">
                  {l1Rows.map((text, index) => (
                    <button
                      class={['preview-table-row', { active: state.value.l1.rowIndex === index }]}
                      onClick={() => { state.value.l1.rowIndex = index }}
                    >
                      <span />
                      <span />
                      <span />
                      <em>{text}</em>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )
      }

      if (item.key === 'l2') {
        return (
          <div class="preview preview-style">
            <div class="style-row">
              {l2Themes.map((name, index) => (
                <button
                  class={['style-swatch', name, { active: state.value.l2.swatchIndex === index }]}
                  onClick={() => { state.value.l2.swatchIndex = index }}
                />
              ))}
            </div>
            <div class="style-card">
              <div class="style-title">Figma MCP 页面还原度分级演示</div>
              <div class="style-body">正文文本 14px / 1.8 行高，强调层级与可读性。</div>
              <div class="style-badges">
                {['圆角 12px', '阴影', '间距 16px'].map((text, index) => (
                  <button
                    class={['style-badge', { active: state.value.l2.badgeIndex === index }]}
                    onClick={() => { state.value.l2.badgeIndex = index }}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
            <div class="style-matrix">
              {[
                { label: 'Primary', value: '#1677ff' },
                { label: 'Text', value: '#333333' },
                { label: 'Radius', value: '12px' }
              ].map((item, index) => (
                <button
                  class={['style-matrix-item', { active: state.value.l2.tokenIndex === index }]}
                  onClick={() => { state.value.l2.tokenIndex = index }}
                >
                  <span class="label">{item.label}</span>
                  <span class="value">{item.value}</span>
                </button>
              ))}
            </div>
            <div class="style-density">
              {l2DensityLabels.map((label, index) => (
                <button
                  class={['style-density-chip', { active: state.value.l2.densityIndex === index }]}
                  onClick={() => { state.value.l2.densityIndex = index }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )
      }

      if (item.key === 'l3') {
        return (
          <div class="preview preview-components">
            <div class="component-card large">
              <div class="component-title">页面拆分结构</div>
              <div class="component-flow">
                {['Page', 'StatCard', 'LineChart', 'AlarmList'].map((text, index) => (
                  <div class="flow-step" key={text}>
                    <button
                      class={['flow-node', { active: state.value.l3.flowIndex === index }]}
                      onClick={() => { state.value.l3.flowIndex = index }}
                    >
                      {text}
                    </button>
                    {index < 3 && <i />}
                  </div>
                ))}
              </div>
            </div>
            <div class="component-row">
              {l3Components.map((item, index) => (
                <button
                  class={['component-card small', { active: state.value.l3.componentIndex === index }]}
                  onClick={() => { state.value.l3.componentIndex = index }}
                >
                  <strong>{item.title}</strong>
                  <span>{item.desc}</span>
                </button>
              ))}
            </div>
            <div class="component-prop-strip">
              {l3Components[state.value.l3.componentIndex].props.map((prop, index) => (
                <button
                  class={['component-prop-pill', { active: state.value.l3.propIndex === index }]}
                  onClick={() => { state.value.l3.propIndex = index }}
                >
                  {prop}
                </button>
              ))}
            </div>
          </div>
        )
      }

      return (
          <div class="preview preview-interaction">
            <div class="interaction-row">
              {l4Buttons.map((text, index) => (
                <button
                  class={['demo-btn', { active: state.value.l4.buttonIndex === index, danger: index === 2 }]}
                  onClick={() => { state.value.l4.buttonIndex = index }}
                >
                  {text}
                </button>
              ))}
            </div>
            <div class="interaction-row tabs">
              {l4Tabs.map((text, index) => (
                <button
                  class={['mini-tab', { active: state.value.l4.tabIndex === index }]}
                  onClick={() => { state.value.l4.tabIndex = index }}
                >
                  {text}
                </button>
              ))}
            </div>
            <div class="interaction-panel">
              <button class="interaction-modal" onClick={() => { state.value.l4.modalOpen = !state.value.l4.modalOpen }}>
                <div class={['interaction-modal-foot', { active: state.value.l4.modalOpen }]}>弹窗：{state.value.l4.modalOpen ? '已打开' : '未打开'}</div>
              </button>
              <div class="interaction-progress">
                {l4Steps.map((_, index) => (
                  <button
                    class={['interaction-dot', { active: state.value.l4.dotIndex === index }]}
                    onClick={() => { state.value.l4.dotIndex = index }}
                  />
                ))}
              </div>
              <div class="interaction-state-bar">
                {l4Steps[state.value.l4.dotIndex]} / {l4Buttons[state.value.l4.buttonIndex]} / {l4Tabs[state.value.l4.tabIndex]}
              </div>
            </div>
          </div>
        )
      }

    // 使用计算属性缓存当前活跃的level，避免每次渲染都重新查找
    const currentLevel = computed(() => {
      return LEVELS.find(item => item.key === activeKey.value) || LEVELS[0]
    })

    const handleTabClick = (key: LevelKey) => {
      // 只有当key确实变化时才更新，避免无效更新
      if (activeKey.value !== key) {
        activeKey.value = key
      }
    }

    return () => {
      const level = currentLevel.value
      return (
        <div class="restoration-level-page" data-theme={activeKey.value}>
          <div class="tabs-card">
            <div class="level-tabs">
              {LEVELS.map(item => (
                <button
                  key={item.key}
                  class={['level-tab', { active: activeKey.value === item.key }]}
                  onClick={() => handleTabClick(item.key)}
                >
                  <span>{item.title}</span>
                  <Tag color={item.tone}>{item.badge}</Tag>
                </button>
              ))}
            </div>

            <div class="level-panel">
              <div class="level-main">
                <div class="preview-shell">
                  {renderPreview(level)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    }
  }
})
