// capabilities 权限白名单回归：2026-10-27「窗口三键点击无反应」事故——
// minimize/toggleMaximize/close（及 F11 setFullscreen）不在 Tauri capability
// 白名单内，invoke 被权限层静默拒绝。本测试锁死源码全部 win.* 调用点所需的
// allow-* 权限必须存在于 capabilities/default.json。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// 源码窗口 API 调用点 → 所需权限（与 src/app/TitleBar、src/composables/useShortcuts、
// src/app/Palette 的 win.* 调用一一对应；新增调用点须同步补这里）
const REQUIRED_WINDOW_PERMISSIONS = [
  'core:window:allow-start-dragging', // TitleBar 拖动
  'core:window:allow-minimize', // 右上角最小化
  'core:window:allow-toggle-maximize', // 右上角最大化
  'core:window:allow-close', // 右上角关闭
  'core:window:allow-set-fullscreen', // F11 / 命令面板全屏
] as const

function loadCapabilities(): { permissions: string[] } {
  // vitest root = open-it/（jsdom 环境 import.meta.url 非 file 协议，用 cwd 定位）
  const path = resolve(process.cwd(), 'src-tauri/capabilities/default.json')
  return JSON.parse(readFileSync(path, 'utf-8'))
}

describe('capabilities 窗口权限白名单（窗口三键失效事故回归）', () => {
  it('全部 win.* 调用点所需的 allow-* 权限齐备', () => {
    const caps = loadCapabilities()
    const owned = new Set(caps.permissions)
    for (const p of REQUIRED_WINDOW_PERMISSIONS) {
      expect(owned.has(p), `缺少权限: ${p}（对应窗口 API 调用会被静默拒绝）`).toBe(true)
    }
  })
})
