// 校验：所有 useSearchTable 调用块中，是否存在不属于 SearchTableConfig 的顶层键
// （这类键在显式映射改造后会丢失透传，需人工确认是否被依赖）
const fs = require('fs')
const path = require('path')

const CONFIG_KEYS = new Set([
  'key', 'className', 'title', 'titleBehind', 'toolbar', 'filter', 'table',
  'requestURL', 'dataSource', 'defaultDescs', 'onInterceptRequest',
  'onInterceptResponse', 'pageSizeOptions', 'multiple', 'multipleValue',
  'columnSettings'
])

const roots = [
  'Z:/frontAndBehind/frontApps/apps',
  'Z:/frontAndBehind/frontApps/packages'
]
const skipDirs = ['node_modules', 'dist', 'ant-design-vue']

function walk(dir, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      if (skipDirs.includes(name)) continue
      walk(full, files)
    } else if (/\.(tsx|ts)$/.test(name)) files.push(full)
  }
  return files
}

// 提取 useSearchTable( 后第一个 {...} 块（括号/引号感知）
function extractBlocks(src) {
  const blocks = []
  let idx = 0
  while (true) {
    const start = src.indexOf('useSearchTable(', idx)
    if (start === -1) break
    const before = src[start - 1]
    if (before && /[A-Za-z0-9_$]/.test(before)) { idx = start + 1; continue }
    let i = start + 'useSearchTable('.length
    let depth = 0, blockStart = -1
    for (; i < src.length; i++) {
      const ch = src[i]
      if (ch === '{') { if (depth === 0) blockStart = i; depth++ }
      else if (ch === '}') { depth--; if (depth === 0) { blocks.push(src.slice(blockStart + 1, i)); break } }
      else if (ch === '(' && depth === 0) break
    }
    idx = i
  }
  return blocks
}

// 只取顶层键：深度 0 处、且形如 key: 或 key( 简写
function topKeys(src) {
  const keys = []
  let depth = 0, i = 0
  while (i < src.length) {
    const ch = src[i]
    if ('{(['.includes(ch)) depth++
    else if ('})]'.includes(ch)) depth--
    else if (depth === 0) {
      const rest = src.slice(i, i + 300)
      // 顶层位置：前面只能是空白/逗号/换行
      const m = /^[\s\n,]*([A-Za-z_$][A-Za-z0-9_$]*)\s*[:({]/.exec(rest)
      if (m && !['if', 'for', 'while', 'return', 'switch', 'catch', 'function', 'typeof', 'new', 'await'].includes(m[1])) {
        keys.push(m[1])
        i += m[0].length
        continue
      }
    }
    i++
  }
  return [...new Set(keys)]
}

const unexpected = {}
let total = 0

for (const root of roots) {
  for (const file of walk(root)) {
    if (file.includes('search-table')) continue
    const src = fs.readFileSync(file, 'utf8')
    if (!/useSearchTable\s*\(/.test(src)) continue
    for (const b of extractBlocks(src)) {
      total++
      for (const k of topKeys(b)) {
        if (!CONFIG_KEYS.has(k)) {
          (unexpected[k] = unexpected[k] || new Set()).add(path.relative('Z:/frontAndBehind', file))
        }
      }
    }
  }
}

console.log(`扫描调用块：${total} 处\n`)
const entries = Object.entries(unexpected)
if (!entries.length) {
  console.log('✅ 无超出 SearchTableConfig 的顶层键 —— 显式映射不会丢任何配置')
} else {
  console.log('⚠️ 以下键不在 SearchTableConfig 内（需人工确认是否被依赖）：\n')
  entries.forEach(([k, files]) => {
    console.log(`  ${k}:`)
    ;[...files].forEach(f => console.log(`    - ${f}`))
  })
}
