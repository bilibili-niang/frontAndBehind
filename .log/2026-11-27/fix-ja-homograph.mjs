import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/locales/'

// 仅修 5 个「中文特有表达、 ja 照抄 zh、en 已真翻」的键。
// 其余 103 个 ja==zh 是日语同形词（操作/保存/名称/成功/今日/命中/小雨…）、
// 品牌名（攒点工具）或占位符单位格式（{n}年/元/kg），日语里本就如此，保留。
const FIX = {
  'market.json': { 'market.detail.rangeSpan': '範囲' },
  'market.json#2': { 'market.ui.events.notFilled': '未入力' },
  'shareAdmin.json': { 'shareAdmin.item.seasonN': '第 {n} シーズン' },
  'sharePublic.json': { 'sharePublic.card.entry.enter': '入る' },
  'quiz.json': { 'quiz.theme.character.name': 'キャラクター分析' }
}

function setPath(obj, path, value) {
  const parts = path.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]]) throw new Error(`missing path: ${path} @ ${parts[i]}`)
    cur = cur[parts[i]]
  }
  const last = parts.at(-1)
  if (cur[last] === undefined) throw new Error(`missing leaf: ${path}`)
  cur[last] = value
}

let total = 0
for (const [entry, vals] of Object.entries(FIX)) {
  const file = entry.split('#')[0]
  const p = root + 'ja-JP/' + file
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  for (const [k, v] of Object.entries(vals)) {
    setPath(json, k, v)
    total++
    console.log('fixed', k, '=>', v)
  }
  fs.writeFileSync(p, JSON.stringify(json, null, 2) + '\n')
}
console.log('total fixed:', total)
