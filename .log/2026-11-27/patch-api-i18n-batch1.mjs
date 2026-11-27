/** Literal 盲区批 AC：五个 api 文件 toast 文案接 bridgeT（模块级纯函数通道）。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const tsv = fs.readFileSync('Z:/frontAndBehind/.log/2026-11-27/api-i18n-batch1.tsv', 'utf8')
  .replace(/^\uFEFF/, '')
  .split('\n')
  .filter((l) => l.includes('\t'))

const zhToKey = new Map()
for (const line of tsv) {
  const [key, , , zh] = line.split('\t')
  zhToKey.set(zh, key)
}

const files = ['api/blog/index.ts', 'api/aiQuiz.ts', 'api/message/index.ts', 'api/github.ts', 'api/cron/index.ts']
const unknown = new Set()

for (const file of files) {
  const p = `${root}${file}`
  let src = fs.readFileSync(p, 'utf8')
  const quote = src.includes("import { reqResolve } from '@pkg/utils'") ? "'" : '"'
  const fromImport = `import { reqResolve } from ${quote}@pkg/utils${quote}`
  if (!src.includes(fromImport)) throw new Error(`${file}: 未找到 reqResolve import`)
  src = src.replace(fromImport, `import { bridgeT, reqResolve } from ${quote}@pkg/utils${quote}`)

  src = src.replace(/(errorMsg|successMsg):\s*(["'])(.*?)\2/g, (match, field, q, text) => {
    if (!/[一-龥]/.test(text)) return match
    const key = zhToKey.get(text)
    if (!key) {
      unknown.add(`${file}: ${text}`)
      return match
    }
    return `${field}: bridgeT('${key}', ${q}${text}${q})`
  })
  fs.writeFileSync(p, src)
  console.log('patched', file)
}

console.log('unmapped Chinese toast strings:', unknown.size)
unknown.forEach((u) => console.log('  UNMAPPED', u))
