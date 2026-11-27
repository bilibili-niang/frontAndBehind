/** Literal 盲区批 AD：api/share/* 五个文件的 toast 文案接 bridgeT。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const tsv = fs.readFileSync('Z:/frontAndBehind/.log/2026-11-27/api-share-i18n.tsv', 'utf8')
  .replace(/^\uFEFF/, '')
  .split('\n')
  .filter((l) => l.includes('\t'))
const zhToKey = new Map()
for (const line of tsv) {
  const [key, , , zh] = line.split('\t')
  zhToKey.set(zh, key)
}

const files = ['api/share/admin.ts', 'api/share/itemManage.ts', 'api/share/jobs.ts', 'api/share/public.ts', 'api/share/report.ts']
const unknown = new Set()

for (const file of files) {
  const p = `${root}${file}`
  let src = fs.readFileSync(p, 'utf8')
  const q = src.includes("import { reqResolve } from '@pkg/utils'") ? "'" : '"'
  const fromImport = `import { reqResolve } from ${q}@pkg/utils${q}`
  if (!src.includes(fromImport)) throw new Error(`${file}: import 未找到`)
  src = src.replace(fromImport, `import { bridgeT, reqResolve } from ${q}@pkg/utils${q}`)

  src = src.replace(/(errorMsg|successMsg):\s*(["'])(.*?)\2/g, (match, field, quote, text) => {
    if (!/[一-龥]/.test(text)) return match
    const key = zhToKey.get(text)
    if (!key) {
      unknown.add(`${file}: ${text}`)
      return match
    }
    return `${field}: bridgeT('${key}', ${quote}${text}${quote})`
  })
  fs.writeFileSync(p, src)
  console.log('patched', file)
}

console.log('unmapped:', unknown.size)
unknown.forEach((u) => console.log('  UNMAPPED', u))
