/** 验证 market_gold_quote_intraday 表结构与入库数据（自测用） */
const { createRequire } = require('module')
const path = require('path')
const req = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = req('mysql2/promise')

async function main() {
  const c = await mysql.createConnection({
    host: '122.51.117.18',
    port: 23303,
    user: 'root',
    password: 'mysql_azHdJz',
    database: 'admin_project',
  })

  const [t] = await c.query("SHOW TABLES LIKE 'market_gold_quote_intraday'")
  console.log('table exists:', t.length > 0)
  if (!t.length) return

  const [d] = await c.query('DESCRIBE market_gold_quote_intraday')
  console.log('columns:', d.map((r) => `${r.Field}:${r.Type}`).join(', '))

  const [agg] = await c.query(
    `SELECT granularity, COUNT(*) AS cnt, COUNT(DISTINCT sourceId) AS sources,
            MIN(barTime) AS firstBar, MAX(barTime) AS lastBar
     FROM market_gold_quote_intraday GROUP BY granularity`
  )
  console.log('agg:', JSON.stringify(agg, null, 1))

  const [sample] = await c.query(
    `SELECT sourceId, granularity, barTime, open, close, high, low, volume
     FROM market_gold_quote_intraday ORDER BY barTime DESC LIMIT 5`
  )
  console.log('sample:', JSON.stringify(sample, null, 1))

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
