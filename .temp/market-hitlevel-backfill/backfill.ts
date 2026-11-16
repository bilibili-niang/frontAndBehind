/**
 * market_event_impact.hitLevel 漏标一次性回填（2026-11-16）
 *
 * 背景：hitLevel 列由迁移 2026-11-13-001 添加，而 followFilledAt 回填发生在 11-12
 * （列存在之前）——这批行的 followT1 数据已在，但 hitLevel 恒为 null，且
 * backfillEventFollowups 只挑 followFilledAt IS NULL 的行，永远不会回头补它们。
 * 实测 493 行（followFilledAt IS NOT NULL AND hitLevel IS NULL，全部 11-12 填充）。
 *
 * 本脚本用与 MarketService.backfillEventFollowups 完全一致的口径（T2-10 幅度分档）
 * 从已存的 followT1 重算 hitLevel，不重查行情：
 *   T+1 均值与判定方向同向：|avg|≥1% strong / ≥0.3% normal / <0.3% weak；反向 miss
 *   中性判定（pctList 非空）flat；pctList 空 → null（保持原样，无关联标的）
 *
 * 安全性：只 UPDATE hitLevel IS NULL 的行；重算口径与线上 job 同源；幂等可重复跑。
 *
 * 运行（默认 dry-run）：
 *   cd backend/apps/crossPlatformBackend
 *   ../../node_modules/.bin/tsx ../../../.temp/market-hitlevel-backfill/backfill.ts --apply
 */
const HOST = process.env.BK_DB_HOST || '122.51.117.18'
const PORT = Number(process.env.BK_DB_PORT || 23303)
const NAME = process.env.BK_DB_NAME || 'admin_project'
const USER = process.env.BK_DB_USER || 'root'
const PASS = process.env.BK_DB_PASS || 'mysql_azHdJz'

const APPLY = process.argv.includes('--apply')

/** 与 MarketService.backfillEventFollowups L346-356 逐字对齐（改口径须两处同步） */
function computeHitLevel(followT1: unknown, direction: string): string | null {
  const t1 = Array.isArray(followT1) ? followT1 : []
  const pctList = t1
    .map((x: any) => (x?.changePct === null || x?.changePct === undefined ? null : Number(x.changePct)))
    .filter((v: any): v is number => v !== null && Number.isFinite(v))
  if (pctList.length && direction !== '中性') {
    const avg = pctList.reduce((a, b) => a + b, 0) / pctList.length
    const aligned = direction === '利好' ? avg > 0 : avg < 0
    const abs = Math.abs(avg)
    return !aligned ? 'miss' : abs >= 1 ? 'strong' : abs >= 0.3 ? 'normal' : 'weak'
  }
  return pctList.length ? 'flat' : null
}

async function main(): Promise<void> {
  const { createRequire } = await import('node:module')
  const requireFromApp = createRequire(process.cwd() + '/package.json')
  const mysql = requireFromApp('mysql2/promise')
  const conn = await mysql.createConnection({
    host: HOST, port: PORT, user: USER, password: PASS, database: NAME, timezone: '+08:00', dateStrings: true
  })
  const q = async (sql: string, p?: unknown[]) => { const [r] = await conn.query(sql, p); return r as any[] }

  const rows = await q(
    `SELECT id, tradeDate, direction, followT1 FROM market_event_impact
     WHERE followFilledAt IS NOT NULL AND hitLevel IS NULL
     ORDER BY tradeDate, id`
  )
  console.log(`待补标行数: ${rows.length}（followFilledAt 已置但 hitLevel 为 null）`)

  const dist: Record<string, number> = {}
  const updates: Array<{ id: number; level: string }> = []
  let keepNull = 0
  for (const r of rows) {
    const level = computeHitLevel(r.followT1, String(r.direction))
    if (level === null) { keepNull++; continue }
    dist[level] = (dist[level] ?? 0) + 1
    updates.push({ id: Number(r.id), level })
  }
  console.log(`重算结果分布: ${JSON.stringify(dist)}；pctList 空保持 null: ${keepNull} 行`)

  if (!APPLY) {
    console.log('\n[dry-run] 未加 --apply，不写库。加 --apply 执行。')
    await conn.end()
    return
  }

  let done = 0
  for (const u of updates) {
    const [r] = await conn.query(
      `UPDATE market_event_impact SET hitLevel = ? WHERE id = ? AND hitLevel IS NULL`,
      [u.level, u.id]
    )
    done += (r as any).affectedRows
  }
  console.log(`已更新 ${done} 行`)

  const after = await q(
    `SELECT COUNT(*) n FROM market_event_impact WHERE followFilledAt IS NOT NULL AND hitLevel IS NULL`
  )
  const dist2 = await q(`SELECT hitLevel, COUNT(*) n FROM market_event_impact GROUP BY hitLevel`)
  console.log(`补标后仍为 null（pctList 空，按设计保留）: ${after[0].n}`)
  console.log(`全表 hitLevel 分布: ${JSON.stringify(dist2)}`)
  await conn.end()
}

main().then(() => process.exit(0)).catch(e => { console.error('失败:', e.message); process.exit(1) })
