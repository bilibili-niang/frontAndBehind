/** 查 cron_config 表结构与现有 id（retention 测试 INSERT 需要显式 id） */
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
  const [d] = await c.query('DESCRIBE cron_config')
  console.log('desc:', d.map((r) => `${r.Field}:${r.Type}:${r.Extra}:null=${r.Null}`).join(' | '))
  const [m] = await c.query('SELECT MAX(id) AS maxId FROM cron_config')
  console.log('maxId:', m[0].maxId)
  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
