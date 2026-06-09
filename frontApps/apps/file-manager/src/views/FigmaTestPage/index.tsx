import { defineComponent, ref } from 'vue'
import {
  DashboardOutlined,
  MonitorOutlined,
  WarningOutlined,
  FileTextOutlined,
  BookOutlined,
  BarChartOutlined,
  SettingOutlined,
  ArrowUpOutlined,
  DesktopOutlined,
  BellOutlined,
  FileDoneOutlined
} from '@ant-design/icons-vue'

// 导入图表组件
import TopologyChart from './components/TopologyChart'
import BarChart from './components/BarChart'
import PieChart from './components/PieChart'
import ProgressList from './components/ProgressList'
import AlarmList from './components/AlarmList'
import LineChart from './components/LineChart'
import WorkOrderList from './components/WorkOrderList'

import type { NavItem, StatCardData } from './types'
import './index.scss'

/**
 * Figma 设计测试页面
 *
 * 基于 Figma 设计稿实现
 * https://www.figma.com/design/10CzVOu2XZHuee8zi4Yc9i/Untitled
 *
 * 设计规范：
 * - 深色主题头部导航栏
 * - 蓝色主色调 #3498DB
 * - 渐变背景
 * - 统计卡片 + 多种图表组件
 */

export default defineComponent({
  name: 'FigmaTestPage',
  setup() {
    const activeNav = ref('overview')
    const currentTime = ref('08:51:10')
    const currentDate = ref('2026/03/05')

    const navItems: NavItem[] = [
      { key: 'overview', label: '系统总览', icon: DashboardOutlined },
      { key: 'monitor', label: '实时监测', icon: MonitorOutlined },
      { key: 'alarm', label: '告警管理', icon: WarningOutlined },
      { key: 'ticket', label: '工单管理', icon: FileTextOutlined },
      { key: 'knowledge', label: '知识库', icon: BookOutlined },
      { key: 'analytics', label: '统计分析', icon: BarChartOutlined },
      { key: 'settings', label: '系统设置', icon: SettingOutlined }
    ]

    // 统计数据（来自 Figma 设计稿）
      const statCards: Array<StatCardData & { iconClass: string, trendClass?: string }> = [
      {
        title: '设备总数',
        value: '148',
        unit: '台',
        trend: '+5.2%',
        icon: DesktopOutlined,
        iconBgColor: '',
        iconClass: 'is-device',
        trendClass: 'is-up'
      },
      {
        title: '在线设备',
        value: '142',
        unit: '台',
        trend: '+2.1%',
        icon: MonitorOutlined,
        iconBgColor: '',
        iconClass: 'is-online',
        trendClass: 'is-up'
      },
      {
        title: '活跃告警',
        value: '8',
        unit: '条',
        trend: '',
        icon: BellOutlined,
        iconBgColor: '',
        iconClass: 'is-alarm'
      },
      {
        title: '工单数量',
        value: '23',
        unit: '个',
        trend: '+8.3%',
        icon: FileDoneOutlined,
        iconBgColor: '',
        iconClass: 'is-ticket',
        trendClass: 'is-up'
      }
    ]

    const renderStatCard = (card: StatCardData & { iconClass: string, trendClass?: string }, index: number) => {
      const IconComponent = card.icon

      return (
        <div key={index} class="stat-card">
          <div class="card-header">
            <div class={['icon-wrapper', card.iconClass]}>
              <IconComponent class="icon" />
            </div>
            {card.trend && (
              <div class={['trend-badge', card.trendClass || 'is-up']}>
                <ArrowUpOutlined />
                <span>{card.trend}</span>
              </div>
            )}
          </div>
          <div class="card-body">
            <div class="card-title">{card.title}</div>
            <div class="card-value">
              <span class="value">{card.value}</span>
              <span class="unit">{card.unit}</span>
            </div>
          </div>
        </div>
      )
    }

    return () => (
      <div class="figma-test-page">
        {/* Header 导航栏 */}
        <header class="page-header">
          <div class="header-container">
            {/* Logo 区域 */}
            <div class="logo-section">
              <div class="logo-icon-wrapper">
                <div class="logo-icon-bg">
                  <DashboardOutlined class="logo-inner-icon" />
                </div>
              </div>
              <h1 class="logo-text">Dashboard</h1>
            </div>

            {/* 导航菜单 */}
            <nav class="nav-menu">
              {navItems.map(item => {
                const IconComponent = item.icon
                return (
                  <button
                    key={item.key}
                    class={['nav-item', { active: activeNav.value === item.key }]}
                    onClick={() => activeNav.value = item.key}
                  >
                    <IconComponent class="nav-icon" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>

            {/* 右侧时间/用户区域 */}
            <div class="header-right">
              <div class="datetime">
                <div class="date">{currentDate.value}</div>
                <div class="time">{currentTime.value}</div>
              </div>
              <div class="user-avatar-wrapper">
                <div class="user-avatar" />
              </div>
            </div>
          </div>
        </header>

        {/* 主内容区域 */}
        <main class="page-content">
          <div class="content-container">
            <section class="dashboard-grid">
              <div class="dashboard-column left-column">
                {renderStatCard(statCards[0], 0)}
                <LineChart />
                <PieChart />
                <ProgressList />
              </div>
              <div class="dashboard-column center-column">
                <div class="center-stats">
                  {renderStatCard(statCards[1], 1)}
                  {renderStatCard(statCards[2], 2)}
                </div>
                <TopologyChart />
              </div>
              <div class="dashboard-column right-column">
                {renderStatCard(statCards[3], 3)}
                <BarChart />
                <AlarmList />
                <WorkOrderList />
              </div>
            </section>
          </div>
        </main>

      </div>
    )
  }
})
