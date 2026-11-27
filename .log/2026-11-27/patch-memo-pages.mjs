/** 备忘录 6 页同构批量。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'
const notes = {
  'excel-memo': 'memoExcelNote', 'word-memo': 'memoWordNote', 'ppt-memo': 'memoPptNote',
  'windows-memo': 'memoWindowsNote', 'linux-memo': 'memoLinuxNote', 'git-memo': 'memoGitNote',
}
const missed = []
for (const [key, noteKey] of Object.entries(notes)) {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')
  if (src.includes("t('tools.item.")) { console.log('skip (done)', key); continue }
  src = src.replace(/(import \{[^}]*\} from 'vue'\n)/, `$1import { useI18n } from 'vue-i18n'\n`)
  src = src.replace(/(setup\(\)\s*\{\n)/, `$1    const { t } = useI18n()\n`)
  src = src.replace(/<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`)
  const before = src
  src = src.replace(/note="[^"]*"/g, `note={t('tools.ui.${noteKey}')}`)
  if (src === before && !src.includes(`note={t('tools.ui.${noteKey}')}`)) missed.push(key + ': note')
  fs.writeFileSync(p, src)
  console.log('patched', key)
}
if (missed.length) { console.log('\n未匹配:', missed.join(', ')) }
