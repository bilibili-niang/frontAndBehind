/** 验证编排落地：工作流 #45 定义 + trigger 任务 + 运行记录（自测用） */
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

  const [wf] = await c.query('SELECT id, name, enabled FROM workflow_definition WHERE id = 45')
  console.log('wf#45:', JSON.stringify(wf))

  const [job] = await c.query(
    `SELECT name, enabled, schedule, config FROM cron_job
     WHERE type = 'workflowTrigger' AND config LIKE '%"definitionId":45%'`
  )
  console.log('trigger job:', JSON.stringify(job))

  const [runs] = await c.query(
    `SELECT id, status, definitionId FROM workflow_run WHERE definitionId = 45 ORDER BY id DESC LIMIT 3`
  )
  console.log('runs:', JSON.stringify(runs))

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
