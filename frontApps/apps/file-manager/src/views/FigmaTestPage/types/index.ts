/**
 * Figma 设计稿类型定义
 */

import type { Component } from 'vue'

/** 导航项 */
export interface NavItem {
  key: string
  label: string
  icon: Component
}

/** 统计卡片数据 */
export interface StatCardData {
  title: string
  value: string
  unit: string
  trend: string
  icon: Component
  iconBgColor: string
}

/** 图表数据点 */
export interface ChartDataPoint {
  month: string
  value: number
}

/** 柱状图数据 */
export interface BarChartData {
  date: string
  value: number
}

/** 饼图数据 */
export interface PieChartData {
  name: string
  value: number
  color: string
}

/** 拓扑图节点 */
export interface TopologyNode {
  id: string
  name: string
  icon: string
  status: 'online' | 'offline' | 'warning'
  x: number
  y: number
}

/** 拓扑图连线 */
export interface TopologyLink {
  from: string
  to: string
}

/** 告警项 */
export interface AlarmItem {
  id: string
  title: string
  description: string
  level: 'high' | 'medium' | 'low'
  time: string
}

/** 进度条数据 */
export interface ProgressData {
  label: string
  value: number
  color: string
}
