/** 分析全局扫描的未解析键：为每个键找出 JSON 里同尾键的候选，判断可否批量映射。 */
import fs from 'node:fs'
import path from 'node:path'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const localeDir = `${root}locales/zh-CN/`
const allKeys = []
for (const f of fs.readdirSync(localeDir).filter(x => x.endsWith('.json'))) {
  const obj = JSON.parse(fs.readFileSync(localeDir + f, 'utf8'))
  const walk = (o, p = '') => {
    for (const [k, v] of Object.entries(o)) {
      const np = p ? `${p}.${k}` : k
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, np)
      else allKeys.push(np)
    }
  }
  walk(obj)
}
const keySet = new Set(allKeys)

const files = []
const scan = (d) => {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n)
    if (p.includes(`${path.sep}locales${path.sep}`)) continue
    const st = fs.statSync(p)
    if (st.isDirectory()) scan(p)
    else if (/\.tsx?$/.test(n)) files.push(p)
  }
}
scan(root)
const bad = new Map()
const re = /\b(t|bridgeT|coreT|tr)\(\s*(['"])([a-zA-Z][\w.]*)\2/g
for (const file of files) {
  for (const m of fs.readFileSync(file, 'utf8').matchAll(re)) {
    if (keySet.has(m[3])) continue
    if (!bad.has(m[3])) bad.set(m[3], new Set())
    bad.get(m[3]).add(path.relative(root, file))
  }
}

let mappable = 0, ambiguous = 0, none = 0
for (const [key, fs2] of bad) {
  if (key.endsWith('.')) { none++; continue } // 动态拼接误报
  const tail = key.slice(key.indexOf('.') + 1)
  const candidates = allKeys.filter(k => k.endsWith(`.${tail}`) && k !== key)
  if (candidates.length === 1) { mappable++; console.log('MAP', key, '->', candidates[0]) }
  else if (candidates.length > 1) { ambiguous++; console.log('AMB', key, '->', candidates.slice(0, 3).join(' | ')) }
  else { none++; console.log('NONE', key, '[' + [...fs2].slice(0, 2).join(',') + ']') }
}
console.log('\nsummary: mappable', mappable, 'ambiguous', ambiguous, 'none', none, 'total', bad.size)
