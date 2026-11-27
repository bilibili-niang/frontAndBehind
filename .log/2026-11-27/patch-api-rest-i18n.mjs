/** Literal 盲区批 AE：剩余 api toast 三语化（market/workflow/llm/pan-crawl/shareHealth）。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const lines = fs.readFileSync('Z:/frontAndBehind/.log/2026-11-27/api-rest-i18n.tsv', 'utf8')
  .replace(/^\uFEFF/, '')
  .split('\n')
  .filter((l) => l.includes('\t'))
const zhToKey = new Map()
for (const line of lines) {
  const [key, , , zh] = line.split('\t')
  zhToKey.set(zh, key)
}

const files = [
  'api/market/index.ts',
  'api/workflow/index.ts',
  'api/llm-provider.ts',
  'api/pan-crawl/index.ts',
  'api/pan-crawl/search-provider.ts',
  'api/shareHealth.ts'
]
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

  // 动态模板 `${isEnabled ? '启用' : '禁用'}成功` 按文件走各自域
  const dynamic = 'successMsg: `${isEnabled ? \'启用\' : \'禁用\'}成功`'
  if (src.includes(dynamic)) {
    const domain = file.includes('llm-provider') ? 'aiProvider' : 'panCrawl'
    src = src.split(dynamic).join(
      `successMsg: bridgeT(isEnabled ? 'api.${domain}.enabledOk' : 'api.${domain}.disabledOk')`
    )
    console.log('  dynamic patched', file)
  }
  fs.writeFileSync(p, src)
  console.log('patched', file)
}

console.log('unmapped:', unknown.size)
unknown.forEach((u) => console.log('  UNMAPPED', u))
