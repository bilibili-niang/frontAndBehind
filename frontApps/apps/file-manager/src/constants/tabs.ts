/**
 * 标签页路由常量定义
 *
 * 本文件用于集中管理所有标签页相关的路由常量，明确区分需要回显和不需要回显的路由。
 *
 * 规则说明：
 * 1. ECHO_TAB_PATHS: 需要回显的路由列表（左上角主要功能标签页）
 *    - 这些路由在页面刷新后会恢复之前的选择状态
 *    - 对应 GlassTabDropdown 组件中显示的主要功能标签
 *
 * 2. NON_ECHO_TAB_PATHS: 不需要回显的路由列表
 *    - 这些路由在页面刷新后不会保留之前的选择状态
 *    - 通常包括：开发工具页、临时功能页等
 *
 * 3. DEV_PATH: 开发环境专属路由
 *    - 仅在开发环境可用
 *    - 不参与任何回显逻辑
 *    - 支持直接通过浏览器地址栏访问
 */

/**
 * 开发环境专属路由路径
 * 仅在开发环境显示和访问，不参与回显逻辑
 */
export const DEV_PATH = '/dev'

/**
 * 需要回显的路由路径列表（左上角主要功能标签页）
 * 这些路由在页面刷新后会自动恢复之前的选择状态
 *
 * 当前包含的主要功能：
 * - /qrcode: 二维码生成器（默认页）
 * - /search: 文件搜索
 * - /file-share: 文件共享
 */
export const ECHO_TAB_PATHS = [
  '/qrcode',
  '/search',
  '/file-share',
] as const

/**
 * 不需要回显的路由路径列表
 * 这些路由在页面刷新后不会保留之前的选择状态
 *
 * 当前包含的功能：
 * - /api-docs: API 文档
 * - /network: 网络模拟
 * - /countdown: 倒计时
 * - /calculator: 计算器
 * - /clipboard: 粘贴板历史
 * - /portkiller: 端口管理
 * - /settings: 设置页面
 * - /dev: 开发工具（仅在开发环境）
 * - /dev/restoration-level: 页面还原度分级演示
 * - /figma-test: Figma 设计测试页面
 */
export const NON_ECHO_TAB_PATHS = [
  '/api-docs',
  '/network',
  '/countdown',
  '/calculator',
  '/clipboard',
  '/portkiller',
  '/settings',
  DEV_PATH,
  '/dev/restoration-level',
  '/figma-test',
] as const

/**
 * 所有有效的标签页路由路径集合
 * 用于快速判断一个路径是否为有效的标签页路由
 */
export const ALL_TAB_PATHS = [
  ...ECHO_TAB_PATHS,
  ...NON_ECHO_TAB_PATHS,
] as const

/**
 * 类型定义：需要回显的路由路径类型
 */
export type EchoTabPath = typeof ECHO_TAB_PATHS[number]

/**
 * 类型定义：不需要回显的路由路径类型
 */
export type NonEchoTabPath = typeof NON_ECHO_TAB_PATHS[number]

/**
 * 类型定义：所有标签页路由路径类型
 */
export type TabPath = EchoTabPath | NonEchoTabPath

/**
 * 判断给定路径是否需要回显
 * @param path - 路由路径
 * @returns 是否需要回显
 */
export function isEchoTabPath(path: string): boolean {
  return ECHO_TAB_PATHS.includes(path as EchoTabPath)
}

/**
 * 判断给定路径是否为有效的标签页路由
 * @param path - 路由路径
 * @returns 是否为有效标签页路由
 */
export function isValidTabPath(path: string): boolean {
  return ALL_TAB_PATHS.includes(path as TabPath)
}

/**
 * 判断给定路径是否为开发环境专属路由
 * @param path - 路由路径
 * @returns 是否为开发环境路由
 */
export function isDevPath(path: string): boolean {
  return path === DEV_PATH
}

/**
 * 获取有效的回显路径
 * 如果给定路径需要回显则返回该路径，否则返回 null
 * @param path - 路由路径
 * @returns 有效的回显路径或 null
 */
export function getValidEchoPath(path: string): EchoTabPath | null {
  return isEchoTabPath(path) ? (path as EchoTabPath) : null
}
