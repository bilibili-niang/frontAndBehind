// ============================================================
// C 端头部导航配置 — LandingHeader 的单一渲染源
// 桌面 nav / 工具下拉 / 移动菜单全部由本配置驱动,
// 新增工具页只需在 tool 组加一条,Header 零改动
// ============================================================

export type NavGroup = 'main' | 'tool'
export type NavAction = 'route' | 'scroll'

export interface NavItem {
  /** 唯一标识 */
  key: string
  /** 显示文字 */
  label: string
  /** main: 主功能平铺; tool: 收进「工具」下拉 */
  group: NavGroup
  /** route: 路由跳转; scroll: 落地页锚点滚动 */
  action: NavAction
  /** action === 'route' 时的目标路径 */
  path?: string
  /** action === 'scroll' 时的锚点区块 id */
  sectionId?: string
  /** false 时不渲染(未上线工具先收录占位) */
  visible?: boolean
  /** 精确命中该路径时给 header 附加的主题皮肤类(前缀命中只做高亮,不换肤) */
  headerSkin?: 'share'
}

/** 取路由首段作为高亮匹配前缀:/share/home → /share */
export const navRoutePrefix = (path: string) => `/${path.split('/').filter(Boolean)[0]}`

export const NAV_CONFIG: NavItem[] = [
  // —— 落地页锚点(仅落地页渲染) ——
  { key: 'features', label: '功能介绍', group: 'main', action: 'scroll', sectionId: 'features' },
  { key: 'templates', label: '模板展示', group: 'main', action: 'scroll', sectionId: 'templates' },
  { key: 'about', label: '关于我们', group: 'main', action: 'scroll', sectionId: 'about' },
  // —— 主功能平铺 ——
  { key: 'resume', label: '简历', group: 'main', action: 'route', path: '/resume/home' },
  {
    key: 'share',
    label: '网盘分享',
    group: 'main',
    action: 'route',
    path: '/share/home',
    headerSkin: 'share',
  },
  // —— 工具下拉 ——
  { key: 'weather', label: '天气预报', group: 'tool', action: 'route', path: '/weather' },
  { key: 'holiday', label: '节假日计算', group: 'tool', action: 'route', path: '/holiday' },
  // 未上线工具先收录,visible: false 不渲染
  { key: 'car3d', label: '3D汽车展示', group: 'tool', action: 'route', path: '/car3d', visible: false },
]
