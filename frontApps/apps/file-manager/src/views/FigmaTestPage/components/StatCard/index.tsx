import { defineComponent, type PropType } from 'vue'
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons-vue'
import './index.scss'

/**
 * 统计卡片组件
 * 
 * 基于 Figma 设计稿实现的统计卡片
 * 包含：图标、趋势指示、标题、数值
 */

export interface StatCardProps {
  /** 卡片标题 */
  title: string
  /** 数值 */
  value: string | number
  /** 单位 */
  unit: string
  /** 趋势百分比（如 +5.2%） */
  trend?: string
  /** 趋势是否上升 */
  isUp?: boolean
  /** 图标 */
  icon: string
  /** 图标背景色 */
  iconBgColor?: string
}

export default defineComponent({
  name: 'StatCard',
  props: {
    title: {
      type: String as PropType<string>,
      required: true
    },
    value: {
      type: [String, Number] as PropType<string | number>,
      required: true
    },
    unit: {
      type: String as PropType<string>,
      required: true
    },
    trend: {
      type: String as PropType<string>,
      default: ''
    },
    isUp: {
      type: Boolean as PropType<boolean>,
      default: true
    },
    icon: {
      type: String as PropType<string>,
      required: true
    },
    iconBgColor: {
      type: String as PropType<string>,
      default: '#e3f2fd'
    }
  },
  setup(props) {
    return () => (
      <div class={`stat-card ${props.iconBgColor}`}>
        <div class="card-header">
          <div class="icon-wrapper">
            <span class="icon">{props.icon}</span>
          </div>
          {props.trend && (
            <div class={`trend-badge ${props.isUp ? 'up' : 'down'}`}>
              {props.isUp ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
              <span>{props.trend}</span>
            </div>
          )}
        </div>
        <div class="card-body">
          <div class="card-title">{props.title}</div>
          <div class="card-value">
            <span class="value">{props.value}</span>
            <span class="unit">{props.unit}</span>
          </div>
        </div>
      </div>
    )
  }
})
