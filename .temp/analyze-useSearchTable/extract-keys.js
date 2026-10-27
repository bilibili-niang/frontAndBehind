// 从所有 useSearchTable({...}) 调用块中提取顶层配置键
// 用法: node extract-keys.js
const fs = require('fs')
const path = require('path')

const roots = [
  'Z:/frontAndBehind/frontApps/apps',
  'Z:/frontAndBehind/frontApps/packages'
]
const skipDirs = ['node_modules', 'dist', 'search-table', 'ant-design-vue']

function walk(dir, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      if (skipDirs.includes(name)) continue
      walk(full, files)
    } else if (/\.(tsx|ts)$/.test(name)) {
      files.push(full)
    }
  }
  return files
}

// 找到 useSearchTable( 后提取括号平衡块，返回块内"顶层"键
function extractCallBlocks(source, fnName) {
  const blocks = []
  let idx = 0
  while (true) {
    const start = source.indexOf(fnName + '(', idx)
    if (start === -1) break
    // 排除 useSearchTableMultiple / useSearchTableRefresh 等
    const before = source[start - 1]
    if (before && /[A-Za-z0-9_$]/.test(before)) { idx = start + 1; continue }
    let i = start + fnName.length + 1
    let depth = 0
    let blockStart = -1
    for (; i < source.length; i++) {
      const ch = source[i]
      if (ch === '{') {
        if (depth === 0) blockStart = i
        depth++
      } else if (ch === '}') {
        depth--
        if (depth === 0) {
          blocks.push({ start: blockStart, end: i, source: source.slice(blockStart + 1, i) })
          break
        }
      } else if (ch === '(' && depth === 0) {
        // useSearchTable() 无配置
        break
      }
    }
    idx = i
  }
  return blocks
}

// 提取块内顶层属性键（深度 0 处的 key: 或 key( 简写）
function topKeys(blockSrc) {
  const keys = []
  let depth = 0
  let i = 0
  const src = blockSrc
  while (i < src.length) {
    const ch = src[i]
    if (ch === '{' || ch === '(' || ch === '[') depth++
    else if (ch === '}' || ch === ')' || ch === ']') depth--
    else if (depth === 0) {
      // 行首位置匹配标识符后跟 : 或 ( （方法简写）
      const m = /^[\s\n,]*([A-Za-z_$][A-Za-z0-9_$]*)\s*[:({]/.exec(src.slice(i, i + 200))
      if (m && !['if', 'for', 'while', 'return', 'switch', 'catch'].includes(m[1])) {
        // 确认这个位置确实在"语句边界"（前面是 , { 或行首）
        keys.push(m[1])
        i += m[0].length
        continue
      }
    }
    i++
  }
  // 去重保持顺序
  return [...new Set(keys)]
}

// 同时提取解构返回值
function extractDestructored(file, src) {
  const results = []
  const re = /(?:const|let)\s*\{([^}]+)\}\s*=\s*useSearchTable\s*\(/g
  let m
  while ((m = re.exec(src))) {
    results.push(m[1].split(',').map(s => s.trim()).filter(Boolean))
  }
  return results
}

const keyUsage = {}   // key -> [file]
const returnUsage = {} // name -> [file]
let callCount = 0
let callFiles = 0

for (const root of roots) {
  for (const file of walk(root)) {
    const src = fs.readFileSync(file, 'utf8')
    if (!/useSearchTable\s*\(/.test(src)) continue
    const blocks = extractCallBlocks(src, 'useSearchTable')
    if (!blocks.length) continue
    callFiles++
    for (const b of blocks) {
      callCount++
      for (const k of topKeys(b.source)) {
        (keyUsage[k] = keyUsage[k] || []).push(path.relative('Z:/frontAndBehind', file))
      }
    }
    for (const names of extractDestructored(file, src)) {
      for (const n of names) {
        const clean = n.split(':')[0].trim()
        ;(returnUsage[clean] = returnUsage[clean] || []).push(path.relative('Z:/frontAndBehind', file))
      }
    }
  }
}

console.log(`=== useSearchTable 调用: ${callCount} 处 / ${callFiles} 文件 ===\n`)
console.log('=== 配置键使用统计（按文件数）===')
Object.entries(keyUsage).sort((a, b) => b[1].length - a[1].length).forEach(([k, files]) => {
  console.log(`${k}: ${files.length} 文件`)
})
console.log('\n=== 返回值解构统计 ===')
Object.entries(returnUsage).sort((a, b) => b[1].length - a[1].length).forEach(([k, files]) => {
  console.log(`${k}: ${files.length} 文件`)
})
