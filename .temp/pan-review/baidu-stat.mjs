import { readFileSync } from 'node:fs'
const lines = readFileSync('Z:/frontAndBehind/.temp/pan-review/tree-progress-pass1-baidu.jsonl', 'utf8').split('\n').filter(Boolean)
const s = { total: lines.length, built: 0, invalid: 0, validNoTree: 0, err: 0 }
const msList = []
const reasons = {}
for (const l of lines) {
  const j = JSON.parse(l)
  if (j.built) s.built++
  else if (j.ls === 2) s.invalid++
  else if (j.ls === 1) s.validNoTree++
  else s.err++
  msList.push(j.ms)
  const key = j.built ? 'OK' : (j.ls === 2 ? 'INVALID' : (j.r || '').slice(0, 44))
  reasons[key] = (reasons[key] || 0) + 1
}
msList.sort((a, b) => a - b)
const pct = (p) => msList[Math.floor(msList.length * p)] || 0
console.log(JSON.stringify(s))
console.log('耗时 ms: p50=' + pct(0.5) + ' p90=' + pct(0.9) + ' p99=' + pct(0.99) + ' max=' + (msList[msList.length-1]||0))
console.log('原因:', JSON.stringify(Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 8)))
