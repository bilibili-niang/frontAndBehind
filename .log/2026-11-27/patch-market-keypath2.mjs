/** 批 AM-fix 续：修复 market.events.* 40 处歧义键（唯一候选映射）。 */
import fs from 'node:fs'
import path from 'node:path'

const src = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const json = JSON.parse(fs.readFileSync(`${src}locales/zh-CN/market.json`, 'utf8'))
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

// 目标：market.events.X → 唯一候选 market.detail.events.X
const fix = new Map()
for (const short of ['market.events.']) {
  // 从所有调用点收集实际短键
}
const files = []
const scan = (d) => {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n)
    if (fs.statSync(p).isDirectory()) scan(p)
    else if (/\.tsx?$/.test(n)) files.push(p)
  }
}
scan(`${src}views/market`)

let total = 0
for (const file of files) {
  let text = fs.readFileSync(file, 'utf8')
  const before = text
  text = text.replace(/\b(t|bridgeT)\(\s*(['"])market\.events\.([^'"]+)\2/g, (m, fn, q, tail) => {
    const short = `market.events.${tail}`
    if (fullSet.has(short)) return m
    const candidate = `market.detail.events.${tail}`
    if (!fullSet.has(candidate)) return m
    total++
    return `${fn}(${q}${candidate}${q}`
  })
  if (text !== before) fs.writeFileSync(file, text)
}
console.log('replaced:', total)
