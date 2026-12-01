// 卡片 i18n key 静态校验（不开浏览器的替代验证）
// 1) 组件里引用的每个静态 key 必须在 zh-CN/en-US/ja-JP 三语 sharePublic.json 中都存在
// 2) 动态模板 key（platform.${...}）：三语前缀下的 key 集合必须一致
// 3) 平台 key 必须覆盖 @pkg/config PLATFORM_META 的全部键，防新平台漏配
// 4) 本次新增的 card.res.* 必须都被组件引用，防冗余死 key
import { readFileSync } from 'node:fs'

const LOC = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales'
const FILES = [
  'Z:/frontAndBehind/frontApps/packages/ui/src/components/resource-card/index.tsx',
  'Z:/frontAndBehind/frontApps/packages/ui/src/components/poster-card/index.tsx',
]
const PLATFORM_META = 'Z:/frontAndBehind/frontApps/packages/config/src/share.ts'

const flatten = (obj, prefix = '', out = new Set()) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out)
    else out.add(key)
  }
  return out
}

const bundles = {}
for (const loc of ['zh-CN', 'en-US', 'ja-JP']) {
  bundles[loc] = flatten(JSON.parse(readFileSync(`${LOC}/${loc}/sharePublic.json`, 'utf8')))
}

const errors = []
const used = new Set()
const dynPrefixes = new Set()

for (const file of FILES) {
  const src = readFileSync(file, 'utf8')
  // 静态 key：bridgeT("...")
  for (const m of src.matchAll(/bridgeT\(\s*"([^"]+)"/g)) used.add(m[1])
  // 模块级 key 常量：key: "sharePublic...."
  for (const m of src.matchAll(/key:\s*"(sharePublic\.[^"]+)"/g)) used.add(m[1])
  // 动态模板：bridgeT(`sharePublic...${`)
  for (const m of src.matchAll(/bridgeT\(\s*`(sharePublic\.[^`$]*)\$\{/g)) dynPrefixes.add(m[1])
}

// 1) 静态 key 三语齐全
for (const key of used) {
  for (const loc of ['zh-CN', 'en-US', 'ja-JP']) {
    if (!bundles[loc].has(key)) errors.push(`[MISSING] ${loc} 缺 key: ${key}`)
  }
}

// 2) 动态前缀：三语 key 集合一致
for (const prefix of dynPrefixes) {
  const sets = {}
  for (const loc of ['zh-CN', 'en-US', 'ja-JP']) {
    sets[loc] = [...bundles[loc]].filter((k) => k.startsWith(prefix)).sort()
    console.log(`${loc} ${prefix}* -> ${sets[loc].length} 项`)
  }
  const zh = sets['zh-CN'].join('|')
  for (const loc of ['en-US', 'ja-JP']) {
    if (sets[loc].join('|') !== zh)
      errors.push(`[SET-MISMATCH] ${loc} 与 zh-CN 前缀 ${prefix} 集合不一致`)
  }
}

// 3) 平台 key 覆盖 PLATFORM_META 全部键
const metaSrc = readFileSync(PLATFORM_META, 'utf8')
const metaBlock = metaSrc.slice(metaSrc.indexOf('export const PLATFORM_META'))
const platforms = [...metaBlock.matchAll(/^\s{2}([A-Z_0-9]+):\s*\{/gm)].map((m) => m[1])
console.log(`PLATFORM_META 键数: ${platforms.length}`)
for (const p of platforms) {
  for (const loc of ['zh-CN', 'en-US', 'ja-JP']) {
    const key = `sharePublic.card.res.platform.${p}`
    if (!bundles[loc].has(key)) errors.push(`[MISSING] ${loc} 缺平台 key: ${key}`)
  }
}

// 3.5) zh-CN 平台值必须与 PLATFORM_META.short 逐字一致（否则中文界面标签会变）
const shorts = {}
for (const m of metaBlock.matchAll(/^\s{2}([A-Z_0-9]+):\s*\{[^}]*?short:\s*'([^']*)'/gm)) {
  shorts[m[1]] = m[2]
}
const zhBundle = JSON.parse(readFileSync(`${LOC}/zh-CN/sharePublic.json`, 'utf8'))
const zhPlatform = zhBundle.sharePublic.card.res.platform
for (const [k, short] of Object.entries(shorts)) {
  if (zhPlatform[k] !== short)
    errors.push(`[ZH-DRIFT] ${k}: zh-CN="${zhPlatform[k]}" 与 short="${short}" 不一致`)
}
console.log(`PLATFORM_META.short 与 zh-CN platform 对齐: ${Object.keys(shorts).length} 项`)

// 4) 新增 res 域全部被引用
const resKeys = [...bundles['zh-CN']].filter((k) => k.startsWith('sharePublic.card.res.'))
for (const key of resKeys) {
  const covered = [...used].some((u) => key.startsWith(u)) || key.includes('.platform.')
  if (!covered) errors.push(`[UNUSED] 未被组件引用: ${key}`)
}

console.log(`\n静态引用 key: ${used.size} | 动态前缀: ${dynPrefixes.size} | card.res.* 新增: ${resKeys.length}`)
if (errors.length) {
  console.log('\n' + errors.join('\n'))
  console.log(`\nFAIL (${errors.length})`)
  process.exit(1)
}
console.log('\nPASS: 三语 key 齐全、动态前缀集合一致、平台键全覆盖、无冗余 key')
