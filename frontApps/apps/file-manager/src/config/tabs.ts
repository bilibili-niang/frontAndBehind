export const DEFAULT_TAB = '/qrcode'

export const TAB_ITEMS = [
  { path: '/qrcode', name: 'qrcode', label: '二维码生成', icon: 'round-circle' },
  { path: '/search', name: 'search', label: '文件搜索', icon: 'search' },
  { path: '/photo-organize', name: 'photo-organize', label: '超级整理', icon: 'image-add' },
  { path: '/file-share', name: 'file-share', label: '文件共享', icon: 'box' },
  { path: '/api-docs', name: 'api-docs', label: 'API 文档', icon: 'notebook-and-pen' },
  { path: '/network', name: 'network', label: '网络模拟', icon: 'trend-two' },
  { path: '/countdown', name: 'countdown', label: '倒计时', icon: 'arrow-down' },
  { path: '/calculator', name: 'calculator', label: '计算器', icon: 'analysis' },
  { path: '/clipboard', name: 'clipboard', label: '粘贴板', icon: 'copy' },
  { path: '/portkiller', name: 'portkiller', label: '端口管理', icon: 'delete' },
  { path: '/dedup', name: 'dedup', label: '文件去重', icon: 'copy' },
  { path: '/settings', name: 'settings', label: '设置', icon: 'seeting' }
] as const

export const TAB_OPTIONS = TAB_ITEMS.map(({ path, label, icon }) => ({
  value: path,
  label,
  icon
}))

export const TAB_ALIASES: Record<string, string> = {
  qrcode: '/qrcode',
  search: '/search',
  photoOrganize: '/photo-organize',
  fileShare: '/file-share',
  'api-docs': '/api-docs',
  network: '/network',
  countdown: '/countdown',
  calculator: '/calculator',
  clipboard: '/clipboard',
  portkiller: '/portkiller',
  dedup: '/dedup',
  settings: '/settings'
}
