/**
 * itemAutoMatch 自动重试循环（2026-10-05）：
 * 搜索源在 dev 环境分钟级抖动（可达/不可达交替），cron 执行遇到 down 窗口会失败。
 * 本循环：触发 execute → 轮询 cron_log 状态 → 失败等 60s 重触发 → 直到 success 或轮次耗尽。
 * 用法：cd backend/apps/crossPlatformBackend && PURGE_TOKEN=... npx tsx ../../../.temp/title-clean-rematch/retry-loop.mts [最大轮数=30]
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const TOKEN = process.env.PURGE_TOKEN!
const BASE = 'http://localhost:3279'
const JOB_ID = '96949baef1fe4e35abb87051571a13bb'
const MAX_ROUNDS = Number(process.argv[2] ?? 30)

async function api(method: string, path: string, body?: unknown) {
  let lastErr: Error | null = null
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'Blade-Auth': TOKEN },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(30000)
      })
      return (await res.json().catch(() => ({ success: false, msg: `HTTP ${res.status}` }))) as any
    } catch (e) {
      lastErr = e as Error
      await new Promise(s => setTimeout(s, 15000))
    }
  }
  throw lastErr ?? new Error('api 重试耗尽')
}

async function latestStatus(): Promise<{ status: string; logId: string } | null> {
  const conn = await (req('mysql2/promise')).createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [r] = await conn.query(`SELECT id, status FROM cron_log WHERE jobType='itemAutoMatch' ORDER BY createdAt DESC LIMIT 1`)
  await conn.end()
  const row = (r as any[])[0]
  return row ? { status: String(row.status), logId: String(row.id) } : null
}

for (let round = 1; round <= MAX_ROUNDS; round++) {
  const trigger = await api('POST', `/api/cron/jobs/${JOB_ID}/execute`)
  const logId = trigger?.data?.logId ?? ''
  console.log(`第${round}轮触发: ${trigger?.success ? '已启动 ' + logId.slice(0, 8) : JSON.stringify(trigger).slice(0, 120)}`)
  if (!trigger?.success) { await new Promise(s => setTimeout(s, 90000)); continue }

  // 轮询本轮结束（status != running），最长 90 分钟
  let finalStatus = 'running'
  for (let poll = 0; poll < 90; poll++) {
    await new Promise(s => setTimeout(s, 60000))
    const st = await latestStatus()
    if (st && st.logId === logId && st.status !== 'running') { finalStatus = st.status; break }
  }
  console.log(`第${round}轮结束: ${finalStatus}`)
  if (finalStatus === 'success') { console.log('一轮成功完成'); break }
  await new Promise(s => setTimeout(s, 60000))
}
console.log('循环结束')
