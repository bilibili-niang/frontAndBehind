/** 保留清理实测：retention=0 → pull → 分钟线应全删、小时线保留 → 恢复 90 */
const { createRequire } = require('module')
const path = require('path')
const req = createRequire(path.join(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = req('mysql2/promise')

const CONNECT = {
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: 'mysql_azHdJz',
  database: 'admin_project',
}

async function counts(c) {
  const [rows] = await c.query(
    'SELECT granularity, COUNT(*) AS cnt FROM market_gold_quote_intraday GROUP BY granularity'
  )
  return Object.fromEntries(rows.map((r) => [r.granularity, r.cnt]))
}

async function setRetention(c, days, desc) {
  // cron_config.id 为 char(32) 手填（非自增），固定 id 保证 upsert 同一行
  await c.query(
    `INSERT INTO cron_config (id, configKey, configValue, description, createdAt, updatedAt)
     VALUES ('goldintradayretentiondays00', 'gold_intraday_retention_days', ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE configValue = VALUES(configValue), description = VALUES(description), updatedAt = NOW()`,
    [String(days), desc]
  )
}

async function pull(token) {
  const res = await fetch('http://localhost:3279/api/market/gold/pull', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  return res.json()
}

async function main() {
  const token = require('fs').readFileSync(path.join(__dirname, 'token.txt'), 'utf8').trim()
  const c = await mysql.createConnection(CONNECT)

  console.log('before:', await counts(c))
  await setRetention(c, 0, '临时测试保留清理（retention-test.cjs）')
  const r1 = await pull(token)
  console.log('pull#1 (retention=0):', JSON.stringify(r1.data))
  console.log('after retention=0:', await counts(c), '← minute 应为 0，hour 保留')

  await setRetention(c, 90, '黄金分钟线保留天数（默认 90）')
  const r2 = await pull(token)
  console.log('pull#2 (retention=90):', JSON.stringify(r2.data))
  console.log('after restore:', await counts(c), '← minute 恢复（源端 2 天重新拉回）')

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
