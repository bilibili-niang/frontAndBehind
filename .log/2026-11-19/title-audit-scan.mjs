// §7.8 双标题审计脚本：比对 routeMeta.title 与页面正文中的重复渲染
// 用法：node .temp/title-audit/scan.mjs
import fs from 'node:fs'
import path from 'node:path'

const base = 'frontApps/apps/admin/src/views'

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, acc)
    else if (e.name === 'index.tsx') acc.push(p)
  }
  return acc
}

const files = walk(base)
const violations = []
const pureOk = []
const noMeta = []

for (const f of files) {
  const src = fs.readFileSync(f, 'utf8')
  const m = src.match(/export const routeMeta[^=]*=\s*\{([\s\S]*?)\n\}/)
  if (!m) {
    noMeta.push(f)
    continue
  }
  const metaBlock = m[1]
  const tm = metaBlock.match(/title:\s*["']([^"']+)["']/)
  if (!tm) continue
  const title = tm[1]
  const isPurePage = /purePage:\s*true/.test(metaBlock)
  const hideInMenu = /hideInMenu:\s*true/.test(metaBlock)

  // 页面正文 = 去掉 routeMeta 块 + 去掉注释后的内容
  const body = src
    .replace(m[0], '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
  // 标题文本出现在正文中（JSX 文本节点、模板字面量、字符串）
  const esc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const dupRe = new RegExp(`(?:[>"\\s'(]|^)${esc}(?:[<"\\s')】])`)
  if (dupRe.test(body)) {
    const item = {
      file: path.relative('frontApps/apps/admin', f).replace(/\\/g, '/'),
      title,
      purePage: isPurePage,
      hideInMenu
    }
    if (isPurePage || hideInMenu) pureOk.push(item)
    else violations.push(item)
  }
}

console.log('=== 后台布局页面中 routeMeta.title 重复渲染（违规，需修复）===')
violations.forEach(v => console.log(`  ${v.file}  「${v.title}」`))
console.log(`  小计: ${violations.length}`)
console.log('')
console.log('=== purePage/hideInMenu 页面标题重复（独立布局，合理保留）===')
pureOk.forEach(v => console.log(`  ${v.file}  「${v.title}」`))
console.log(`  小计: ${pureOk.length}`)
console.log('')
console.log(`扫描页面总数: ${files.length}（无 routeMeta: ${noMeta.length}）`)
