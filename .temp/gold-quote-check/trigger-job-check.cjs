/** 查 workflowTrigger 任务中 definitionId=45 的行（JSON 空格格式差异，用 REGEXP 兜） */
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
  const [rows] = await c.query(
    `SELECT name, enabled, schedule, scheduleType, config
     FROM cron_job
     WHERE type = 'workflowTrigger' AND (name LIKE '%黄金%' OR config REGEXP 'definitionId[^0-9]*45([^0-9]|$)')`
  )
  console.log(JSON.stringify(rows, null, 1))
  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
