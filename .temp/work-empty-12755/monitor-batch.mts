/** 百度批量建树任务监控:每 5 分钟采样,remaining=0 或超时 3.5h 结束,输出最终成败分布 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const ids = JSON.parse(fs.readFileSync('R:/frontAndBehind/.temp/work-empty-12755/baidu-coded-no-tree-ids.json', 'utf-8'))
const JOB_START = '2026-10-11 15:25:00' // 任务触发时刻(UTC),失败原因统计窗口起点

async function sample() {
  const rows: any[] = await seq.query(
    `SELECT SUM(hasTree=1) AS built, SUM(hasTree=0) AS remaining, COUNT(*) AS total FROM share WHERE id IN (:ids)`,
    { replacements: { ids }, type: 'SELECT' },
  )
  return (rows as any[])[0] as { built: number; remaining: number; total: number }
}

const deadline = Date.now() + 3.5 * 3600 * 1000
let last = { built: -1, remaining: -1, total: 427 }
while (Date.now() < deadline) {
  try {
    last = await sample()
    console.log(`[${new Date().toISOString().slice(11, 19)}] 已建树 ${last.built} / 待处理 ${last.remaining} / 共 ${last.total}`)
    if (last.remaining === 0) { console.log('全部条目已出结果'); break }
  } catch (e) { console.log(`采样失败(下轮重试): ${(e as Error).message.slice(0, 120)}`) }
  await new Promise((r) => setTimeout(r, 5 * 60 * 1000))
}

// 最终统计:本轮窗口内 BAIDU 探测 reason 分布
try {
  const rows: any[] = await seq.query(
    `SELECT
       SUM(message LIKE '%递归建树成功%') AS treeOk,
       SUM(message LIKE '%缺 shareid%') AS freqBlocked,
       SUM(message LIKE '%失效%') AS invalid,
       SUM(message LIKE '%-21%') AS punished,
       COUNT(*) AS total
     FROM app_log
     WHERE category='ShareFileTree' AND message LIKE '%BAIDU%' AND message LIKE '%/1000%' AND createdAt >= :start`,
    { replacements: { start: JOB_START }, type: 'SELECT' },
  )
  const s = (rows as any[])[0]
  console.log(`=== 本轮统计 === 建树成功 ${s.treeOk} | 频控缺shareid ${s.freqBlocked} | 失效 ${s.invalid} | -21处罚 ${s.punished} | 日志总条 ${s.total}`)
} catch (e) { console.log(`统计失败: ${(e as Error).message.slice(0, 120)}`) }
await seq.close()
