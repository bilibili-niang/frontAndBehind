/**
 * 全局 i18n 缺键扫描：合并所有域叶子键，扫描 src 下 t()/bridgeT()/coreT() 的字面量 key。
 * 只读，不修改文件。用于判断 market 键路径 bug 是否跨域存在。
 */
import fs from 'node:fs'
import path from 'node:path'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const localeDir = `${root}locales/zh-CN/`

// 1) 收集所有域叶子键（域名 = JSON 文件名）
const allKeys = new Set()
const domainOf = new Map()
for (const f of fs.readdirSync(localeDir).filter(x => x.endsWith('.json'))) {
  const obj = JSON.parse(fs.readFileSync(localeDir + f, 'utf8'))
  const walk = (o, p = '') => {
    for (const [k, v] of Object.entries(o)) {
      const np = p ? `${p}.${k}` : k
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, np)
      else { allKeys.add(np); domainOf.set(np, f.replace('.json', '')) }
    }
  }
  walk(obj)
}
console.log('total leaf keys (zh-CN):', allKeys.size, '| domains:', fs.readdirSync(localeDir).filter(x => x.endsWith('.json')).length)

// 2) 扫描所有 ts/tsx 的字面量 key 调用
const files = []
const scan = (d) => {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n)
    if (p.includes(`${path.sep}locales${path.sep}`)) continue // 跳过 locales 目录自身
    const st = fs.statSync(p)
    if (st.isDirectory()) scan(p)
    else if (/\.tsx?$/.test(n)) files.push(p)
  }
}
scan(root)

const bad = new Map() // key -> Set(files)
const re = /\b(t|bridgeT|coreT|tr)\(\s*(['"])([a-zA-Z][\w.]*)\2/g
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  for (const m of text.matchAll(re)) {
    const key = m[3]
    if (allKeys.has(key)) continue
    // 跳过常见非 i18n 调用：t('...') 可能是第三方库，但白名单 key 前缀过滤
    if (!bad.has(key)) bad.set(key, new Set())
    bad.get(key).add(path.relative(root, file))
  }
}

console.log('unresolved literal keys:', bad.size)
const byPrefix = new Map()
for (const [key, fs2] of bad) {
  const prefix = key.split('.')[0]
  byPrefix.set(prefix, (byPrefix.get(prefix) || 0) + 1)
}
console.log('by prefix:', JSON.stringify([...byPrefix].sort((a, b) => b[1] - a[1])))
for (const [key, fs2] of [...bad].sort((a, b) => b[1].size - a[1].size).slice(0, 60)) {
  console.log(`  ${key}  (${fs2.size} files)`, [...fs2].slice(0, 3).join(', '))
}
