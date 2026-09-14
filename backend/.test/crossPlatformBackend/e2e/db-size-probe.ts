/**
 * 远程库体积探针（只读，2026-09-14）
 * 查当前 .env 所连库的总大小 / 表数 / 最大表 TOP10 / share_report 行数（确认测试数据已清理）。
 */

import seq from '@/config/db'

;(async () => {
  const qi = (sql: string) => (seq as any).query(sql, { raw: true })

  const [[sizeRow]] = (await qi(`
    SELECT
      ROUND(SUM(data_length + index_length) / 1024 / 1024, 1) AS size_mb,
      COUNT(*) AS table_count
    FROM information_schema.tables
    WHERE table_schema = DATABASE()
  `)) as any[]
  console.log(`DB=${'`(DATABASE())'}`)
  console.log(`TOTAL_MB=${sizeRow.size_mb} TABLES=${sizeRow.table_count}`)

  const [top] = (await qi(`
    SELECT table_name AS t,
           ROUND((data_length + index_length) / 1024 / 1024, 1) AS mb,
           table_rows AS approx_rows
    FROM information_schema.tables
    WHERE table_schema = DATABASE()
    ORDER BY (data_length + index_length) DESC
    LIMIT 10
  `)) as any[]
  console.log('TOP10:')
  for (const r of top) console.log(`  ${r.t}  ${r.mb}MB  ~${r.approx_rows}行`)

  const [srRows] = (await qi(`SELECT COUNT(*) AS c FROM share_report`).catch(() => [[{ c: -1 }]])) as any[]
  console.log(`SHARE_REPORT_ROWS=${srRows[0]?.c} (-1 = 表不存在，可能被生产容器差集 DROP，部署新代码时自动重建)`)
  await (seq as any).close()
  process.exit(0)
})().catch((e) => {
  console.error('ERR=' + String(e).slice(0, 300))
  process.exit(1)
})
