/**
 * 批量补齐 P3 批次漏 import（由 typecheck 错误清单驱动，非凭记忆）
 * 输入：/tmp/admin-errs2.txt（TS2304 错误行）
 * 规则：
 *  - useI18n → vue-i18n
 *  - bridgeT → @pkg/utils（若已有该包 import 则合并进花括号）
 *  - platformText / linkStatusText → @/constants/share（同上合并）
 *  - 保留文件既有引号/分号风格；仅插在最后一个 import 行之后
 */
import fs from 'node:fs'

const errText = fs.readFileSync(process.argv[2], 'utf8')
const byFile = new Map()
for (const line of errText.split('\n')) {
  const m = line.match(/^(src\/\S+?)\(\d+,\d+\): error TS2304: Cannot find name '([^']+)'/)
  if (!m) continue
  if (!byFile.has(m[1])) byFile.set(m[1], new Set())
  byFile.get(m[1]).add(m[2])
}

const SOURCE = {
  useI18n: 'vue-i18n',
  bridgeT: '@pkg/utils',
  platformText: '@/constants/share',
  linkStatusText: '@/constants/share',
}

const root = 'Z:/frontAndBehind/frontApps/apps/admin/'
let fileCount = 0
let symbolCount = 0

for (const [file, syms] of byFile) {
  const path = root + file
  const src = fs.readFileSync(path, 'utf8')
  const lines = src.split('\n')
  const quote = src.includes('from "') ? '"' : `'`
  const semi = src.includes(';') ? ';' : ''
  const additions = []

  for (const sym of syms) {
    if (!(sym in SOURCE)) continue
    const mod = SOURCE[sym]
    // 若文件已通过任意 import 导入该符号则跳过
    const imported = lines.some((l) =>
      new RegExp(`^import\\s*\\{[^}]*\\b${sym}\\b[^}]*\\}\\s*from\\s*['"]`).test(l)
    )
    if (imported) continue

    // 优先合并进同模块已有 import 的花括号
    const mergeIdx = lines.findIndex((l) =>
      new RegExp(`^import\\s*\\{[^}]*\\}\\s*from\\s*['"]${mod.replace(/[@/]/g, '\\$&')}['"]`).test(l)
    )
    if (mergeIdx >= 0) {
      lines[mergeIdx] = lines[mergeIdx].replace(/\{([^}]*)\}/, (_all, names) => `{ ${names.trim()}, ${sym} }`)
    } else {
      additions.push(`import { ${sym} } from ${quote}${mod}${quote}${semi}`)
    }
    symbolCount++
  }

  if (additions.length) {
    // 插在最后一个 import 行之后（含多行 import 的收尾行）
    let lastImport = 0
    let inMulti = false
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      if (inMulti) {
        if (/\}\s*from\s*['"]/.test(l)) { lastImport = i; inMulti = false }
        continue
      }
      if (/^import\s*\{/.test(l) && !/\}\s*from\s*['"]/.test(l)) { inMulti = true; continue }
      if (/^import\s/.test(l)) lastImport = i
    }
    lines.splice(lastImport + 1, 0, ...additions)
    fs.writeFileSync(path, lines.join('\n'))
    fileCount++
    console.log(`${file}  <-  ${additions.join(' | ')}`)
  }
}
console.log(`\nDONE: ${fileCount} files, ${symbolCount} symbols`)
