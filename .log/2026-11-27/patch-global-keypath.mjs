/**
 * 全局 i18n 键路径批量修复：对未解析字面量键，若 JSON 里存在唯一尾键候选则替换。
 * 复用 analyze-missing-keys.mjs 的映射逻辑（111 映射 / 0 歧义），只动字面量调用点。
 */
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

// 建映射：每个未解析键 → 唯一候选
const map = new Map()
for (const file of files) {
  for (const m of fs.readFileSync(file, 'utf8').matchAll(/\b(t|bridgeT|coreT|tr)\(\s*(['"])([a-zA-Z][\w.]*)\2/g)) {
    const key = m[3]
    if (keySet.has(key) || key.endsWith('.') || map.has(key)) continue
    const tail = key.slice(key.indexOf('.') + 1)
    const candidates = allKeys.filter(k => k.endsWith(`.${tail}`) && k !== key)
    if (candidates.length === 1) map.set(key, candidates[0])
  }
}
console.log('mapping rules:', map.size)

let total = 0
const report = []
for (const file of files) {
  let text = fs.readFileSync(file, 'utf8')
  const before = text
  for (const [bad, good] of map) {
    const re = new RegExp(`\\b(t|bridgeT|coreT|tr)\\(\\s*(['"])${bad.replace(/\./g, '\\.')}\\2`, 'g')
    const n = (text.match(re) || []).length
    if (!n) continue
    text = text.replace(re, (m, fn, q) => `${fn}(${q}${good}${q}`)
    total += n
  }
  if (text !== before) {
    fs.writeFileSync(file, text)
    report.push(`${path.relative(root, file)}`)
  }
}
console.log('replaced calls:', total, '| files:', report.length)
report.forEach(r => console.log(' ', r))
