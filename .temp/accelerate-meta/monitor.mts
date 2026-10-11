/**
 * 三线加速实时监控：每 3 分钟输出一行快照（只读）。
 * 监控项：无树队列 / 刮削队列 / matched 累计 / 本地加速器最新批次 / 生产最新批次。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/accelerate-meta/monitor.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default

const q = async (sql: string): Promise<any> => {
  const [rows] = await db.query(sql) as any[]
  return rows?.[0] ?? {}
}

const snapshot = async () => {
  const now = new Date().toISOString().slice(11, 19)
  const noTree = await q(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND status=0
      AND linkStatus IN (0,1) AND hasTree=0 AND platform IN ('ALIYUN','BAIDU','QUARK')`)
  const enrich = await q(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL
      AND metaMatchStatus='unmatched' AND hasTree=1`)
  const matched = await q(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND metaMatchStatus='matched'`)
  const prodEnrich = await q(`SELECT CONCAT(LEFT(message,60),' @',DATE_FORMAT(createdAt,'%H:%i')) s FROM cron_log
      WHERE jobType='metaEnrich' AND status='success' ORDER BY createdAt DESC LIMIT 1`)
  const localTree = await q(`SELECT COUNT(*) c FROM share WHERE hasTree=1 AND updatedAt >= '2026-10-10 14:42:00'`)

  console.log(`[${now}] 无树 ${noTree.c} | 刮削队列 ${enrich.c} | matched ${matched.c} | 本地新建树 ${localTree.c} | 生产刮削批: ${prodEnrich.s}`)
}

while (true) {
  try {
    await snapshot()
  } catch (e: any) {
    console.log(`[${new Date().toISOString().slice(11, 19)}] 监控查询异常: ${e?.message?.slice(0, 100)}`)
  }
  await new Promise(r => setTimeout(r, 3 * 60 * 1000))
}
