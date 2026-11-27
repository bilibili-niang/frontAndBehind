import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/'
const lines = fs.readFileSync('Z:/frontAndBehind/.log/2026-11-27/match-modal-i18n.tsv', 'utf8')
  .replace(/^\uFEFF/, '').split('\n').filter((l) => l.startsWith('__MM__'))
for (const [lang, col] of [['zh-CN', 3], ['en-US', 1], ['ja-JP', 2]]) {
  const p = `${root}${lang}/shareAdmin.json`
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  json.shareAdmin.matchModal = json.shareAdmin.matchModal ?? {}
  for (const line of lines) {
    const [key, en, ja, zh] = line.split('\t')
    json.shareAdmin.matchModal[key.replace('__MM__', '')] = [undefined, en, ja, zh][col]
  }
  fs.writeFileSync(p, `${JSON.stringify(json, null, 2)}\n`)
  console.log(lang, 'matchModal keys:', Object.keys(json.shareAdmin.matchModal).length)
}
