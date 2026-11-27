/**
 * 批 AM-fix：修复 market 家族 t()/bridgeT() 键路径系统性错误。
 * 代码用 market.<子树>.<key>，JSON 真源是 market.detail.events.<子树>.<key>。
 * 只替换「短键不存在 + 唯一长键存在」的调用点，避免误伤。
 */
import fs from 'node:fs'
import path from 'node:path'

const src = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const json = JSON.parse(fs.readFileSync(`${src}locales/zh-CN/market.json`, 'utf8'))

// 收集 JSON 内所有叶子键的完整路径（market.xxx）
const leaves = []
const walk = (o, p = '') => {
  for (const [k, v] of Object.entries(o)) {
    const np = p ? `${p}.${k}` : k
    if (v && typeof v === 'object') walk(v, np)
    else leaves.push(np)
  }
}
walk(json)
const fullSet = new Set(leaves)
// 短键 = 去掉 market.detail.events. 前缀；若存在同名叶子且唯一，建立映射
const shortToFull = new Map()
for (const full of leaves) {
  if (!full.startsWith('market.detail.events.')) continue
  const short = full.slice('market.detail.events.'.length)
  if (fullSet.has(`market.${short}`)) continue // 短键本身已是合法键，跳过
  if (shortToFull.has(short)) throw new Error(`ambiguous short key: ${short}`)
  shortToFull.set(short, full)
}
console.log('mapped short keys:', shortToFull.size)

// 收集 market 家族下所有 ts/tsx 文件（排除已修好的 gold）
const files = []
const scan = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name)
    const st = fs.statSync(p)
    if (st.isDirectory()) scan(p)
    else if (/\.tsx?$/.test(name)) files.push(p)
  }
}
scan(`${src}views/market`)

let total = 0
const report = []
for (const file of files) {
  let text = fs.readFileSync(file, 'utf8')
  const before = text
  // 匹配 t('market.xxx') / bridgeT("market.xxx") 等，含可选第二参
  const re = /\b(t|bridgeT)\(\s*(['"])(market\.([^'"]+))\2/g
  text = text.replace(re, (m, fn, q, key, tail) => {
    const full = shortToFull.get(tail)
    if (!full) return m
    total++
    return `${fn}(${q}${full}${q}`
  })
  if (text !== before) {
    fs.writeFileSync(file, text)
    const n = (text.match(/market\.detail\.events\./g) || []).length - (before.match(/market\.detail\.events\./g) || []).length
    report.push(`${path.relative(src, file)}: +${n}`)
  }
}
console.log('replaced calls:', total)
report.forEach(r => console.log(' ', r))
