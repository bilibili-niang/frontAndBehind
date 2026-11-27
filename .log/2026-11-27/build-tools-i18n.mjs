/**
 * 从 TSV 翻译表 + TOOL_REGISTRY 生成 tools 消息域三语 JSON
 * TSV 格式：
 *  - 工具行：key \t en-title \t en-desc \t ja-title \t ja-desc（5 列，zh 从注册表取）
 *  - 分类行：__CATEGORY__key \t en \t ja（3 列，zh 从 TOOL_CATEGORIES 取）
 *  - UI 行：__UI__key \t en \t ja \t zh（4 列，zh 显式给出）
 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const logdir = 'Z:/frontAndBehind/.log/2026-11-27/'

// 1) 读注册表（zh 真源）
const regSrc = fs.readFileSync(root + 'constants/tools.ts', 'utf8')
const re = /\{ key: '([^']+)', title: '([^']+)',(?: labelKey: '[^']+', descKey: '[^']+',)? description: '([^']+)', icon: '[^']+', category: '([^']+)', dependencyLevel: '([^']+)', wave: (\d), keywords: \[([^\]]*)\] \}/g
const tools = [...regSrc.matchAll(re)].map((m) => ({ key: m[1], title: m[2], desc: m[3], category: m[4] }))
if (tools.length !== 109) throw new Error(`注册表数量异常: ${tools.length}`)

// 分类 zh 列表 + 稳定 key 映射
const catZh = [...new Set(tools.map((t) => t.category))]
const catKey = {
  '备忘录': 'memo', '计算器': 'calculator', '转换器': 'converter', '文本': 'text',
  '图片和视频': 'image_video', '测量计时': 'measure_time', '加密安全': 'crypto_security',
  '网络': 'network', '网页工具': 'web', '开发工具': 'dev', '信息查询': 'info',
}
if (catZh.some((c) => !catKey[c])) throw new Error('分类 key 映射不全: ' + catZh.filter((c) => !catKey[c]))

// 2) 读翻译表
const rows = {}
for (const part of ['part1', 'part2', 'part3', 'part4', 'part5', 'part6', 'part7', 'part8', 'part9', 'part10', 'part11', 'part12', 'part13', 'part14', 'part15', 'part16', 'part17', 'part18', 'part19', 'part20']) {
    const text = fs.readFileSync(`${logdir}tools-i18n-${part}.tsv`, 'utf8').replace(/^\uFEFF/, '')
    for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const cols = line.split('\t')
    if (rows[cols[0]]) throw new Error('重复 key: ' + cols[0])
    rows[cols[0]] = cols
  }
}

// 3) 组装三语消息树
const bundles = {
  'zh-CN': { tools: { category: {}, item: {}, ui: {} } },
  'en-US': { tools: { category: {}, item: {}, ui: {} } },
  'ja-JP': { tools: { category: {}, item: {}, ui: {} } },
}
const missing = []
for (const t of tools) {
  const r = rows[t.key]
  if (!r || r.length < 5) { missing.push(t.key); continue }
  for (const lang of ['zh-CN', 'en-US', 'ja-JP']) bundles[lang].tools.item[t.key] = { title: '', desc: '' }
  bundles['zh-CN'].tools.item[t.key] = { title: t.title, desc: t.desc }
  bundles['en-US'].tools.item[t.key] = { title: r[1], desc: r[2] }
  bundles['ja-JP'].tools.item[t.key] = { title: r[3], desc: r[4] }
}
for (const c of catZh) {
  const k = catKey[c]
  const r = rows['__CATEGORY__' + k]
  if (!r || r.length < 3) { missing.push('category:' + k); continue }
  bundles['zh-CN'].tools.category[k] = c
  bundles['en-US'].tools.category[k] = r[1]
  bundles['ja-JP'].tools.category[k] = r[2]
}
for (const [key, r] of Object.entries(rows)) {
  if (!key.startsWith('__UI__')) continue
  if (r.length < 4) { missing.push(key); continue }
  const k = key.slice(6)
  bundles['zh-CN'].tools.ui[k] = r[3]
  bundles['en-US'].tools.ui[k] = r[1]
  bundles['ja-JP'].tools.ui[k] = r[2]
}
if (missing.length) throw new Error('翻译缺失: ' + missing.join(', '))

for (const lang of ['zh-CN', 'en-US', 'ja-JP']) {
  const out = root + `locales/${lang}/tools.json`
  fs.writeFileSync(out, JSON.stringify(bundles[lang], null, 2) + '\n')
  console.log(lang, 'items:', Object.keys(bundles[lang].tools.item).length,
    'cats:', Object.keys(bundles[lang].tools.category).length,
    'ui:', Object.keys(bundles[lang].tools.ui).length)
}
console.log('DONE')
