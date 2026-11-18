/** 远程生产库 goldPull 工作流调度核查：定义是否启用、运行记录与最后运行时间 */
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

  const [defs] = await c.query('SELECT id, name, enabled FROM workflow_definition')
  console.log('defs:', JSON.stringify(defs, null, 1))

  const [st] = await c.query('SELECT status, COUNT(*) c, MAX(createdAt) lastAt FROM workflow_run GROUP BY status')
  console.log('runs by status:', JSON.stringify(st, null, 1))

  const [gp] = await c.query(
    `SELECT definitionName, status, COUNT(*) c, MAX(createdAt) lastAt
     FROM workflow_run
     WHERE definitionSnapshot LIKE '%goldPull%'
     GROUP BY definitionName, status`
  )
  console.log('goldPull runs:', JSON.stringify(gp, null, 1))

  // cron_config 里 gold 相关配置
  const [cfg] = await c.query(
    `SELECT configKey, updatedAt FROM cron_config WHERE configKey LIKE '%gold%' OR configKey LIKE '%market%'`
  )
  console.log('gold/market cron_config:', JSON.stringify(cfg, null, 1))

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
