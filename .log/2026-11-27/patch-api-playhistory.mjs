/** 批 AH：api/playHistory.ts 7 处 toast 三语化（bridgeT）+ api.json 增 playHistory 子树。 */
import fs from 'node:fs'

const base = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const tsvPath = 'Z:/frontAndBehind/.log/2026-11-27/api-playhistory-i18n.tsv'

// 读 TSV（key / en / ja / zh），带 BOM 兼容
const rows = fs.readFileSync(tsvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((line) => {
  const [key, en, ja, zh] = line.split('\t')
  return { key, en, ja, zh }
})
if (rows.length !== 7) throw new Error(`expected 7 rows, got ${rows.length}`)

const zhToKey = new Map(rows.map((r) => [r.zh, r.key]))
const nested = (full) => full.split('.') // 完整路径 api.playHistory.xxx
const setNested = (obj, parts, value) => {
  let cur = obj
  for (const p of parts.slice(0, -1)) cur = cur[p] ||= {}
  cur[parts.at(-1)] = value
}

// 1) 三语 api.json 增键
for (const [lang, field] of [['zh-CN', 'zh'], ['en-US', 'en'], ['ja-JP', 'ja']]) {
  const p = `${base}locales/${lang}/api.json`
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  delete json.playHistory // 清理首轮误写在根层级的键
  for (const r of rows) setNested(json, nested(r.key), r[field])
  fs.writeFileSync(p, `${JSON.stringify(json, null, 2)}\n`)
  console.log('json patched', lang)
}

// 2) playHistory.ts：补 bridgeT import + 包 7 处 toast
const p = `${base}api/playHistory.ts`
let src = fs.readFileSync(p, 'utf8')
if (!src.includes('import { bridgeT, reqResolve } from "@pkg/utils";')) {
  src = src.replace('import { reqResolve } from "@pkg/utils";', 'import { bridgeT, reqResolve } from "@pkg/utils";')
}
const missed = []
for (const [zh, key] of zhToKey) {
  const from = `"${zh}"`
  if (src.includes(`bridgeT('${key}', ${from})`)) continue // 幂等：已包裹
  if (!src.includes(from)) {
    missed.push(from)
    continue
  }
  src = src.split(from).join(`bridgeT('${key}', "${zh}")`)
}
fs.writeFileSync(p, src)
console.log('ts patched; missed =', missed.length, missed)
