/** 远程生产库：盘中采集工作流（42/43）定义与 workflowTrigger 任务排期核查 */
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
    'SELECT id, name, enabled, settings, nodes FROM workflow_definition WHERE id IN (42, 43)'
  )
  for (const r of rows) {
    const parsed = typeof r.nodes === 'string' ? JSON.parse(r.nodes) : r.nodes
    const nodes = (parsed || []).map((n) => n.type || n.nodeType)
    console.log(`wf#${r.id} ${r.name} enabled=${r.enabled} nodes=${JSON.stringify(nodes)}`)
    console.log(`  settings=${JSON.stringify(r.settings)}`)
  }

  const [jobs] = await c.query(
    `SELECT id, name, enabled, scheduleType, schedule, intervalValue, intervalUnit, config
     FROM cron_job WHERE type = 'workflowTrigger' OR name LIKE '%盘中%' OR name LIKE '%黄金%'`
  )
  console.log('trigger jobs:', JSON.stringify(jobs, null, 1))

  await c.end()
}

main().catch((e) => {
  console.error('ERR', e.message)
  process.exit(1)
})
