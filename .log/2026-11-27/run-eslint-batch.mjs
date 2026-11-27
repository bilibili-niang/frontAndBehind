/** 单次进程内对多文件跑 ESLint（FlatESLint API），避免逐文件 pnpm 启动。 */
import { createRequire } from 'node:module'
import fs from 'node:fs'

const require = createRequire('Z:/frontAndBehind/frontApps/apps/admin/package.json')
const { ESLint } = require('eslint')
const files = fs.readFileSync('Z:/frontAndBehind/.log/2026-11-27/my-ts-list.txt', 'utf8').trim().split(/\r?\n/).map(f => `Z:/frontAndBehind/frontApps/apps/admin/${f}`)
const eslint = new ESLint({ cwd: 'Z:/frontAndBehind/frontApps/apps/admin' })
const results = await eslint.lintFiles(files)
let errors = 0, warnings = 0
const formatter = await eslint.loadFormatter('stylish')
for (const r of results) {
  errors += r.errorCount
  warnings += r.warningCount
}
const output = formatter.format(results)
if (output.trim()) console.log(output.slice(0, 8000))
console.log(`FILES=${results.length} ERRORS=${errors} WARNINGS=${warnings}`)
process.exit(errors > 0 ? 1 : 0)
