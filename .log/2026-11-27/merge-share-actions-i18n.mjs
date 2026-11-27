/** 把 share-actions-i18n.tsv 合入三语 shareAdmin.json 的 shareAdmin.actions 段。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/'
const lines = fs
  .readFileSync('Z:/frontAndBehind/.log/2026-11-27/share-actions-i18n.tsv', 'utf8')
  .replace(/^\uFEFF/, '') // 首行 BOM 会让第一个 key 变成 \uFEFFlinkNoPending
  .split('\n')
  .filter((l) => l.startsWith('__ACT__'))

for (const [lang, col] of [['zh-CN', 3], ['en-US', 1], ['ja-JP', 2]]) {
  // TSV 列序：0=key, 1=en, 2=ja, 3=zh（col 即列号，无需再减一）
  const p = `${root}${lang}/shareAdmin.json`
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  json.shareAdmin.actions = json.shareAdmin.actions ?? {}
  for (const line of lines) {
    const [key, en, ja, zh] = line.split('\t')
    const name = key.replace('__ACT__', '')
    json.shareAdmin.actions[name] = [undefined, en, ja, zh][col]
  }
  fs.writeFileSync(p, `${JSON.stringify(json, null, 2)}\n`)
  console.log(lang, 'actions keys:', Object.keys(json.shareAdmin.actions).length)
}
