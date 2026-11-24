import { readFileSync } from 'node:fs'
const lines = readFileSync('Z:/frontAndBehind/.temp/pan-review/tree-progress-pass1-aliyun.jsonl', 'utf8').split('\n').filter(Boolean)
const s = { total: lines.length, built: 0, invalid: 0, validNoTree: 0, err: 0 }
const reasons = {}
const invalidSamples = []
for (const l of lines) {
  const j = JSON.parse(l)
  if (j.built) s.built++
  else if (j.ls === 2) { s.invalid++; if (invalidSamples.length < 5) invalidSamples.push(j.r) }
  else if (j.ls === 1) s.validNoTree++
  else s.err++
  const key = j.built ? 'OK' : (j.ls === 2 ? 'INVALID' : (j.r || '').slice(0, 46))
  reasons[key] = (reasons[key] || 0) + 1
}
console.log(JSON.stringify(s))
console.log('原因分布:', JSON.stringify(Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 10)))
console.log('失效样本:', JSON.stringify(invalidSamples))
