import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'

// 1. navConfig.ts：NavItem 加 labelKey 字段 + 8 项并列 labelKey（label 中文保留作兜底/数据值）
{
  const p = root + 'constants/navConfig.ts'
  let s = fs.readFileSync(p, 'utf8')
  const anchor = '  /** 显示文字 */\r\n  label: string\r\n'
  if (!s.includes(anchor)) throw new Error('NavItem label anchor missing')
  s = s.replace(anchor, anchor + '  /** i18n 键（渲染优先，label 作兜底/数据值保留） */\r\n  labelKey: string\r\n')

  const pairs = [
    ["{ key: 'resume', label: '简历',", "{ key: 'resume', label: '简历', labelKey: 'menu.nav.resume',"],
    ["{ key: 'quiz', label: 'AI 测试',", "{ key: 'quiz', label: 'AI 测试', labelKey: 'menu.nav.quiz',"],
    ["    label: '网盘分享',\r\n    group: 'main',", "    label: '网盘分享',\r\n    labelKey: 'menu.nav.share',\r\n    group: 'main',"],
    ["    label: '文章',\r\n    group: 'main',", "    label: '文章',\r\n    labelKey: 'menu.nav.blog',\r\n    group: 'main',"],
    ["{ key: 'weather', label: '天气预报',", "{ key: 'weather', label: '天气预报', labelKey: 'menu.nav.weather',"],
    ["{ key: 'holiday', label: '节假日计算',", "{ key: 'holiday', label: '节假日计算', labelKey: 'menu.nav.holiday',"],
    ["{ key: 'shareRank', label: '资源榜单',", "{ key: 'shareRank', label: '资源榜单', labelKey: 'menu.nav.shareRank',"],
    ["{ key: 'car3d', label: '3D汽车展示',", "{ key: 'car3d', label: '3D汽车展示', labelKey: 'menu.nav.car3d',"]
  ]
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error(`navConfig anchor missing: ${from}`)
    s = s.replace(from, to)
  }
  fs.writeFileSync(p, s)
  console.log('navConfig.ts: +labelKey field + 8 items')
}

// 2. LandingHeader.tsx：两处 {item.label} → {t(item.labelKey)}；传给 ToolMegaMenu 的 classicItems 加 labelKey
{
  const p = root + 'components/landing/LandingHeader.tsx'
  let s = fs.readFileSync(p, 'utf8')
  const n = (s.match(/\{item\.label\}/g) || []).length
  if (n !== 2) throw new Error(`expected 2 {item.label}, got ${n}`)
  s = s.replace(/\{item\.label\}/g, '{t(item.labelKey)}')
  const from = 'classicItems={toolItems.map((item) => ({ key: item.key, label: item.label, path: item.path }))}'
  const to = 'classicItems={toolItems.map((item) => ({ key: item.key, label: item.label, labelKey: item.labelKey, path: item.path }))}'
  if (!s.includes(from)) throw new Error('classicItems anchor missing')
  s = s.replace(from, to)
  fs.writeFileSync(p, s)
  console.log('LandingHeader.tsx: 2 render points + classicItems labelKey')
}

// 3. ToolMegaMenu/index.tsx：MegaClassicItem 加 labelKey，渲染点改 t(item.labelKey)
{
  const p = root + 'components/landing/ToolMegaMenu/index.tsx'
  let s = fs.readFileSync(p, 'utf8')
  const iface = 'export interface MegaClassicItem {\r\n  key: string\r\n  label: string\r\n  path: string\r\n}'
  if (!s.includes(iface)) throw new Error('MegaClassicItem iface anchor missing')
  s = s.replace(iface, 'export interface MegaClassicItem {\r\n  key: string\r\n  label: string\r\n  labelKey: string\r\n  path: string\r\n}')
  const from = '                    {item.label}\r\n'
  if (!s.includes(from)) throw new Error('ToolMegaMenu render anchor missing')
  s = s.replace(from, '                    {t(item.labelKey)}\r\n')
  fs.writeFileSync(p, s)
  console.log('ToolMegaMenu: iface +labelKey, render → t(labelKey)')
}

// 4. 三语 menu.json 追加 menu.nav.* 8 键
const NAV = {
  'zh-CN': { resume: '简历', quiz: 'AI 测试', share: '网盘分享', blog: '文章', weather: '天气预报', holiday: '节假日计算', shareRank: '资源榜单', car3d: '3D汽车展示' },
  'en-US': { resume: 'Résumé', quiz: 'AI Quiz', share: 'Cloud Drive', blog: 'Articles', weather: 'Weather', holiday: 'Holidays', shareRank: 'Resource Ranking', car3d: '3D Car Show' },
  'ja-JP': { resume: '履歴書', quiz: 'AIクイズ', share: 'クラウドドライブ', blog: '記事', weather: '天気予報', holiday: '祝日計算', shareRank: 'リソースランキング', car3d: '3Dカープレビュー' }
}
for (const [lang, vals] of Object.entries(NAV)) {
  const p = root + `locales/${lang}/menu.json`
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  json.menu.nav = { ...(json.menu.nav || {}), ...vals }
  fs.writeFileSync(p, JSON.stringify(json, null, 2) + '\n')
  console.log(lang, 'menu.nav keys:', Object.keys(json.menu.nav).length)
}
