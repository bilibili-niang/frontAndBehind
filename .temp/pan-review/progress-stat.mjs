import { readFileSync, existsSync } from 'node:fs'
const f = 'Z:/frontAndBehind/.temp/pan-review/tree-progress-pass1.jsonl'
if (!existsSync(f)) { console.log('(进度文件未生成)'); process.exit(0) }
const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean)
const stat = { total: lines.length, built: 0, invalid: 0, validNoTree: 0, err: 0 }
const byPlat = {}
const reasons = {}
for (const l of lines) {
  try {
    const j = JSON.parse(l)
    if (j.built) stat.built++
    else if (j.ls === 2) stat.invalid++
    else if (j.ls === 1) stat.validNoTree++
    else stat.err++
    byPlat[j.p] = (byPlat[j.p] || 0) + 1
    const key = j.built ? 'OK' : (j.r || '').slice(0, 40)
    reasons[key] = (reasons[key] || 0) + 1
  } catch { /* skip */ }
}
console.log(JSON.stringify(stat))
console.log('按平台:', JSON.stringify(byPlat))
console.log('原因 TOP:', JSON.stringify(Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 8)))
