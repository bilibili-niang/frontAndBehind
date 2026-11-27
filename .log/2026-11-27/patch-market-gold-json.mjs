/** 只向 market.json 的 gold 子树末尾追加新键（保留原紧凑格式，避免 JSON.stringify 全量重排）。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/'
const tsvPath = 'Z:/frontAndBehind/.log/2026-11-27/market-gold-i18n.tsv'
const rows = fs.readFileSync(tsvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((line) => {
  const [key, en, ja, zh] = line.split('\t')
  return { key, en, ja, zh }
})
const PREFIX = 'market.detail.events.gold.'
const goldRows = rows.filter((r) => r.key.startsWith(PREFIX))
if (goldRows.length !== rows.length) throw new Error('non-gold key found')

for (const [lang, field] of [['zh-CN', 'zh'], ['en-US', 'en'], ['ja-JP', 'ja']]) {
  const p = `${root}${lang}/market.json`
  const text = fs.readFileSync(p, 'utf8')
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)

  // 定位 gold 子树的 loading 行（其后紧跟 4 空格缩进的 "}"）
  let idx = -1
  for (let i = 0; i < lines.length - 1; i++) {
    if (/"loading":\s*"/.test(lines[i]) && /^\s{4}\}/.test(lines[i + 1])) { idx = i; break }
  }
  if (idx < 0) throw new Error(`${lang}: gold loading anchor not found`)

  // loading 行补尾逗号（若尚无）
  if (!/,\s*$/.test(lines[idx])) lines[idx] = `${lines[idx].replace(/\s+$/, '')},`

  // 插入新键：逐行、逐行带逗号，最后一行不带
  const additions = goldRows.map((r, i) => {
    const leaf = r.key.slice(PREFIX.length)
    const value = r[field].replace(/"/g, '\\"')
    const comma = i < goldRows.length - 1 ? ',' : ''
    return `      "${leaf}": "${value}"${comma}`
  })
  lines.splice(idx + 1, 0, ...additions)

  fs.writeFileSync(p, lines.join(eol))

  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  const g = json.market.detail.events.gold
  const missing = goldRows.filter((r) => g[r.key.slice(PREFIX.length)] === undefined)
  console.log(lang, 'gold keys:', Object.keys(g).length, 'missing:', missing.length, 'parsed OK')
}
