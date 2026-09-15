/**
 * 探测已部署的 /share/list 接口实际返回字段
 *
 * 背景：公司 shell curl 走 Squid 代理不通外网，Node fetch 默认不读 http_proxy 直连出网。
 * 用途：对比线上容器返回的 records[0] 字段集合与本仓库 Share 模型 26 列，判断
 *       「缺字段」是线上跑旧代码（模型少列）还是数据为 null（字段在、值空）。
 *
 * 用法：node .temp/check-deployed-share-list/probe.mjs
 */
const BASE = process.env.BASE_URL || 'https://api.fight4beauty.com'

/** 本仓库 src/schema/share/Share.ts 定义的全部列（2026-09-15 版本） */
const MODEL_FIELDS = [
  'id', 'userId', 'title', 'url', 'urlHash', 'platform', 'categoryId', 'extractCode',
  'status', 'linkStatus', 'linkCheckedAt', 'linkCheckReason', 'viewCount', 'sourceType',
  'taskId', 'searchQuery', 'source', 'fileTree', 'tmdbMeta', 'recoveryPages', 'manualMatch',
  'aiReviewStatus', 'aiReviewResult', 'aiReviewedAt', 'createdAt', 'updatedAt'
]

const res = await fetch(`${BASE}/share/list?current=1&size=2`, {
  headers: { Accept: 'application/json' },
  signal: AbortSignal.timeout(20000)
})
console.log('HTTP', res.status, '| server:', res.headers.get('server') || '(无)')

const body = await res.json()
if (!body?.success) {
  console.log('业务失败:', body?.code, body?.msg)
  process.exit(1)
}

const { records, total } = body.data
console.log(`total=${total} 本次 records=${records.length}`)
if (!records.length) process.exit(0)

const keys = Object.keys(records[0]).sort()
console.log(`\n线上返回字段数: ${keys.length}`)
console.log(JSON.stringify(keys))

const missing = MODEL_FIELDS.filter(f => !keys.includes(f))
console.log(`\n模型有但线上缺 (${missing.length}):`, missing.length ? missing : '(无)')
const extra = keys.filter(k => !MODEL_FIELDS.includes(k))
console.log(`线上有但模型无 (${extra.length}):`, extra.length ? extra : '(无)')

for (const [i, r] of records.entries()) {
  const nulls = keys.filter(k => r[k] === null)
  console.log(`\nrecords[${i}] 值为 null 的字段:`, JSON.stringify(nulls))
}
