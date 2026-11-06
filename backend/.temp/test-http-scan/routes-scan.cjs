// 临时勘察脚本 v2：逐行状态机提取 controller 路由矩阵（method path 鉴权 body）——只读不改
const fs = require('fs')
const path = require('path')
const root = path.resolve('apps/crossPlatformBackend/src/controller')
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name)
    return e.isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : []
  })
}
for (const f of walk(root).sort()) {
  const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/)
  const rel = path.relative(root, f).split(path.sep).join('/')
  const out = []
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('@routeConfig({')) continue
    // 收集 routeConfig 块内的 method/path
    let method = '', routePath = ''
    for (let j = i; j < Math.min(i + 10, lines.length); j++) {
      const mm = lines[j].match(/method:\s*'(\w+)'/)
      const pm = lines[j].match(/path:\s*'([^']+)'/)
      if (mm) method = mm[1].toUpperCase()
      if (pm) routePath = pm[1]
      if (lines[j].includes('})')) break
    }
    // 块结束后向后最多 8 行找装饰器与方法名
    let auth = 'PUBLIC', body = ''
    for (let j = i + 1; j < Math.min(i + 12, lines.length); j++) {
      const line = lines[j]
      if (/@middlewares\(\[/.test(line)) {
        auth = line.includes('roleMust') ? 'ADMIN' : line.includes('jwtMust') ? 'JWT' : 'OTHER'
      }
      const bm = line.match(/@body\(([^)]*)\)/)
      if (bm) body = 'BODY(' + bm[1].trim().split(/\s+/)[0] + ')'
      const fm = line.match(/(?:async\s+)?(\w+)\s*\(\s*ctx/)
      if (fm && !line.includes('@')) {
        out.push(method.padEnd(6) + ' ' + routePath.padEnd(44) + ' ' + auth.padEnd(7) + body + '  fn=' + fm[1])
        break
      }
    }
  }
  if (out.length) {
    console.log('### ' + rel)
    out.forEach((o) => console.log('  ' + o))
  }
}
