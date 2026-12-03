// 静态验证：装修域 5 个路由入口是否还会回引包根 lib.ts（TDZ 根因链）
import fs from 'node:fs'
import path from 'node:path'

const root = 'P:/frontAndBehind/frontApps/packages/decoration'
const target = path.join(root, 'lib.ts').replace(/\\/g, '/')
const entries = [
  'src/components/navigation/list/index.tsx',
  'src/components/decorationPage/list/index.tsx',
  'src/components/decorationPage/new/index.tsx',
  'src/components/systempage/list/index.tsx',
  'src/components/systempage/decorate/index.tsx'
]

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) {
    if (spec === '@pkg/decoration') return target
    return null
  }
  const base = path.resolve(path.dirname(fromFile), spec)
  const cands = [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
  for (const c of cands) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c.replace(/\\/g, '/')
  return null
}

function scan(entry) {
  const seen = new Set()
  const hits = []
  function walk(file, trail) {
    if (seen.has(file)) return
    seen.add(file)
    if (file === target) { hits.push(trail.concat(file)); return }
    if (!file.endsWith('.ts') && !file.endsWith('.tsx')) return
    const src = fs.readFileSync(file, 'utf8')
    const re = /(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g
    let m
    while ((m = re.exec(src))) {
      const spec = m[1] || m[2]
      // 忽略 import type —— 编译期擦除，不构成运行时环
      if (/import\s+type\b/.test(m[0])) continue
      const next = resolveImport(file, spec)
      if (next) walk(next, trail.concat(file))
    }
  }
  walk(path.join(root, entry).replace(/\\/g, '/'), [])
  return { seen: seen.size, hits }
}

let total = 0
for (const e of entries) {
  const r = scan(e)
  total += r.hits.length
  console.log(e, '-> 扫描', r.seen, '文件, 回引 lib.ts 路径', r.hits.length)
  for (const h of r.hits.slice(0, 3)) console.log('   ', h.map(p => p.replace(root + '/', '')).join(' -> '))
}
console.log('总回引路径数:', total)
