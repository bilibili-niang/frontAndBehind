/**
 * M6 历史回补自测（.docs/11-18/黄金金价历史回补与五分钟档需求.md §10）
 * 依赖本地 dev 后端（3279，.env.development）在跑。
 * 步骤：登录取 token → POST /market/gold/pull（四档含 22 年日线回补）→
 *       GET bars（day/min5 断言）→ 非法 granularity 断言 BAD_REQUEST → 用后删 token。
 * 库内四档聚合另行跑 intraday-verify.cjs（直连远程库）。
 */
const { readFileSync, writeFileSync, existsSync, unlinkSync } = require('fs')
const { join } = require('path')

const BASE = 'http://127.0.0.1:3279'
const TOKEN_FILE = join(__dirname, 'token.txt')

let token = null
async function login() {
  for (const [userName, password] of [['admin', '123456'], ['icestone', 'icestone233']]) {
    const res = await fetch(`${BASE}/api/user/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName, password }),
    })
    const json = await res.json().catch(() => null)
    const tk = json?.data?.token || json?.token || json?.data?.accessToken
    if (res.ok && json?.success !== false && tk) {
      token = tk
      writeFileSync(TOKEN_FILE, tk)
      console.log(`[login] ok as ${userName}`)
      return
    }
    console.log(`[login] ${userName} failed: HTTP ${res.status} ${JSON.stringify(json).slice(0, 120)}`)
  }
  throw new Error('login failed')
}

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
  })
  const json = await res.json().catch(() => null)
  return { status: res.status, json }
}

async function main() {
  await login()

  // 1) pull：四档入库（day 全历史 + min5 13 天 + hour/minute），耗时较长
  const started = Date.now()
  const pull = await api('/api/market/gold/pull', { method: 'POST' })
  const sec = ((Date.now() - started) / 1000).toFixed(1)
  const pd = pull.json?.data
  if (!pull.json?.success) throw new Error(`pull failed: ${JSON.stringify(pull.json).slice(0, 300)}`)
  console.log(`[pull] ${sec}s intradayRows=${pd.intradayRows} okCount=${pd.okCount}/${pd.total} sourceStatus=${JSON.stringify(pd.sourceStatus)}`)

  // 2) bars day：2004 起升序全量
  const day = await api('/api/market/gold/bars?sourceId=AU9999&granularity=day&size=6000')
  const dayRecs = day.json?.data?.records || []
  console.log(`[day] total=${day.json?.data?.total} first=${dayRecs[0]?.barTime} last=${dayRecs.at(-1)?.barTime}`)
  if (!dayRecs.length) throw new Error('day bars empty')
  // barTime 出口是 ISO UTC 串（Date 序列化产物），比对须换算——库内是北京墙钟 2004-01-02 00:00
  const firstMs = new Date(dayRecs[0].barTime).getTime()
  if (firstMs !== new Date('2004-01-02T00:00:00+08:00').getTime()) throw new Error(`day first bar expected 2004-01-02 北京, got ${dayRecs[0].barTime}`)
  if (day.json.data.total < 5000) throw new Error(`day total ${day.json.data.total} < 5000（全历史未回补齐）`)
  if (typeof dayRecs[0].close !== 'number') throw new Error('day close not Number normalized')

  // 3) bars min5：约 13 天存量
  const m5 = await api('/api/market/gold/bars?sourceId=AU9999&granularity=min5&size=10000')
  const m5Recs = m5.json?.data?.records || []
  console.log(`[min5] total=${m5.json?.data?.total} first=${m5Recs[0]?.barTime} last=${m5Recs.at(-1)?.barTime}`)
  if (!m5Recs.length) throw new Error('min5 bars empty')

  // 4) 非法粒度：BAD_REQUEST 不静默回落
  const bad = await api('/api/market/gold/bars?sourceId=AU9999&granularity=5min')
  console.log(`[bad] HTTP ${bad.status} code=${bad.json?.code} msg=${bad.json?.msg}`)
  if (bad.json?.success !== false) throw new Error('invalid granularity should BAD_REQUEST')

  // 5) 库内聚合（四档行数/品种数）由同目录 intraday-verify.cjs 单独核查（直连远程库，凭据硬编码与同套脚本一致）
  console.log('\nALL PASS（HTTP 断言层；库内聚合跑 intraday-verify.cjs）')
}

main()
  .catch((e) => { console.error('FAIL:', e.message); process.exitCode = 1 })
  .finally(() => { if (existsSync(TOKEN_FILE)) unlinkSync(TOKEN_FILE) })
