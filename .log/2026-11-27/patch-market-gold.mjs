/** 批 AM-gold：views/market/gold 三语化 + 修正既有 bridgeT 错误键路径。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/'
const tsvPath = 'Z:/frontAndBehind/.log/2026-11-27/market-gold-i18n.tsv'
const rows = fs.readFileSync(tsvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((line) => {
  const [key, en, ja, zh] = line.split('\t')
  return { key, en, ja, zh }
})
const zhToKey = new Map(rows.map((r) => [r.zh, r.key]))

// 1) 三语 market.json 追加子树（不覆盖已有键）
const setNested = (obj, parts, value) => {
  let cur = obj
  for (const p of parts.slice(0, -1)) cur = cur[p] ||= {}
  if (cur[parts.at(-1)] !== undefined) throw new Error(`key exists: ${parts.join('.')}`)
  cur[parts.at(-1)] = value
}
for (const [lang, field] of [['zh-CN', 'zh'], ['en-US', 'en'], ['ja-JP', 'ja']]) {
  const p = `${root}locales/${lang}/market.json`
  const json = JSON.parse(fs.readFileSync(p, 'utf8'))
  for (const r of rows) setNested(json, r.key.split('.'), r[field])
  fs.writeFileSync(p, `${JSON.stringify(json, null, 2)}\n`)
  console.log('json patched', lang)
}

// 2) gold/index.tsx：精确锚点替换（含修正错误键路径）
const p = `${root}views/market/gold/index.tsx`
let src = fs.readFileSync(p, 'utf8')
const missed = []
const rep = (from, to) => {
  if (!src.includes(from)) {
    missed.push(JSON.stringify(from))
    return
  }
  src = src.split(from).join(to)
}

// 2a) 修正既有错误键路径（market.gold.* → market.detail.events.gold.*；market.multiSource → ...events.multiSource）
rep('bridgeT("market.gold.futures")', `bridgeT("market.detail.events.gold.futures")`)
rep('bridgeT("market.multiSource")', `bridgeT("market.detail.events.multiSource")`)
rep('bridgeT("market.gold.tradeDate", { d: tradeDate.value })', `bridgeT("market.detail.events.gold.tradeDate", { d: tradeDate.value })`)
rep('bridgeT("market.gold.refresh")', `bridgeT("market.detail.events.gold.refresh")`)
rep('bridgeT("market.gold.loading")', `bridgeT("market.detail.events.gold.loading")`)
// 2b) granularityHint 的 8 个返回文案 + 三元
rep("activeSource.value === 'AG0' ? '期货日线收录自 2012 年全历史（新浪期货）' : '期货日线收录自 2008 年全历史（新浪期货）'",
  `activeSource.value === 'AG0' ? bridgeT("market.detail.events.gold.hintFuturesDayAG0") : bridgeT("market.detail.events.gold.hintFuturesDay")`)
// 2c) 其余简单字面量：按 zh→key 映射包 bridgeT（跳过已处理的两条期货日线）
const skipZh = new Set(['期货日线收录自 2012 年全历史（新浪期货）', '期货日线收录自 2008 年全历史（新浪期货）'])
// 先处理带插值的动态文案（精确整段）
rep("const tail = data.intradayRows ? `，细粒度 ${data.intradayRows} 根` : ''",
  "const tail = data.intradayRows ? bridgeT('market.detail.events.gold.pullOkTail', { n: data.intradayRows }) : ''")
rep("message.warning({ key: 'gold-pull', content: `成功 ${data.okCount} 源/${data.total} 行${tail}；失败：${failMsg}`, duration: 5 })",
  "message.warning({ key: 'gold-pull', content: bridgeT('market.detail.events.gold.pullWarn', { succ: data.okCount, n: data.total, tail, fail: failMsg }), duration: 5 })")
rep("message.success({ key: 'gold-pull', content: `抓取完成：${data.total} 行${tail}`, duration: 3 })",
  "message.success({ key: 'gold-pull', content: bridgeT('market.detail.events.gold.pullOk', { n: data.total, tail }), duration: 3 })")
rep("label: `${s.productName ?? s.sourceId}（期货）`",
  "label: bridgeT('market.detail.events.gold.futuresTag', { name: s.productName ?? s.sourceId })")
// colLatest 的列头单位 '元/kg'/'元/克' 是计量单位（数据口径），保留不翻
// 2d) 简单字符串字面量：逐条 zh→bridgeT（用单引号包裹的精确命中，避免误伤注释）
for (const [zh, key] of zhToKey) {
  if (skipZh.has(zh)) continue
  const q = `'${zh}'`
  if (!src.includes(q)) continue
  src = src.split(q).join(`bridgeT('${key}')`)
}
fs.writeFileSync(p, src)
console.log('ts patched; missed =', missed.length)
missed.forEach(m => console.log('  MISS', m))
