/**
 * Admin Index - 后台管理一级菜单占位
 *
 * 仅用于为 /admin/* 子路由提供父菜单的标题和图标，
 * 实际不会渲染，会由 MainLayout 重定向到默认子页。
 */

import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'

export const routeMeta: RouteMeta = {
  title: '资源分享',
  icon: 'analysis',
  // 2026-10-05 用户需求：资源分享菜单组排侧边栏第一位（负值 = 排在全部默认组之前）
  order: -1,
  requiresAuth: true,
  hideInMenu: true
}

export default defineComponent({
  name: 'AdminIndex',
  setup() {
    return () => <div />
  }
})
