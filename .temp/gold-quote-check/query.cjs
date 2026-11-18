/** 远程生产库黄金行情数据核查：表行数、按源聚合、pullTime 粒度 */
const { createRequire } = require('module')
const path = require('path')
// 脚本在 .temp/ 下，解析不到 pnpm 依赖，createRequire 指向 backend 根（§17.14）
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

  const [tables] = await c.query("SHOW TABLES LIKE '%gold%'")
  console.log('gold tables:', JSON.stringify(tables))

  const [agg] = await c.query(`
    SELECT sourceType, sourceId, productName, COUNT(*) AS cnt,
           MIN(tradeDate) AS firstDate, MAX(tradeDate) AS lastDate,
           MAX(pullTime) AS lastPull
    FROM market_gold_quote
    GROUP BY sourceType, sourceId, productName
    ORDER BY sourceType, sourceId`)
  console.log('agg:', JSON.stringify(agg, null, 1))

  // 同一 (sourceType, sourceId, tradeDate) 是否多行 / pullTime 是否一天多次
  const [dup] = await c.query(`
    SELECT tradeDate, sourceType, sourceId, COUNT(*) AS rowsPerDay,
           COUNT(DISTINCT DATE_FORMAT(pullTime, '%Y-%m-%d %H')) AS distinctHours
    FROM market_gold_quote
    GROUP BY tradeDate, sourceType, sourceId
    HAVING rowsPerDay > 1
    ORDER BY tradeDate DESC LIMIT 20`)
  console.log('multiRowDays:', JSON.stringify(dup, null, 1))

  const [recent] = await c.query(`
    SELECT id, sourceType, sourceId, latestPrice, tradeDate, pullTime, updatedAt
    FROM market_gold_quote ORDER BY tradeDate DESC, pullTime DESC LIMIT 10`)
  console.log('recent:', JSON.stringify(recent, null, 1))

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
