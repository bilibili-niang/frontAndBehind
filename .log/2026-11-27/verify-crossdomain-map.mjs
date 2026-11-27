/** 验证跨域映射的译文是否语义等价：列出每个映射规则的三语值。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/'
const langs = ['zh-CN', 'en-US', 'ja-JP']
const bundles = {}
for (const l of langs) {
  const b = {}
  for (const f of fs.readdirSync(root + l).filter(x => x.endsWith('.json'))) Object.assign(b, JSON.parse(fs.readFileSync(root + l + '/' + f, 'utf8')))
  bundles[l] = b
}
// 从 patch 脚本的规则重建：读所有旧调用（已从 git 拿不到），改用硬编码本批跨域映射清单
const cross = [
  ['common.confirm.cancel', 'core.confirm.cancel'],
  ['common.confirm.ok', 'core.confirm.ok'],
  ['common.action.delete', 'perm.action.delete'],
  ['shareAdmin.action.edit', 'perm.action.edit'],
  ['shareAdmin.action.delete', 'perm.action.delete'],
  ['shareAdmin.item.edges', null],
  ['workflow.run.titleLine', null],
  ['workflow.editor.run', null],
]
const get = (b, k) => k.split('.').reduce((x, p) => x?.[p], b)
for (const [bad, good] of cross) {
  if (!good) { console.log(bad, '=> [NEW KEY NEEDED]'); continue }
  const vals = langs.map(l => `${l}=${JSON.stringify(get(bundles[l], good))}`)
  console.log(bad, '->', good, '|', vals.join(' | '))
}
