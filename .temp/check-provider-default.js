const mysql = require('Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')
;(async () => {
  const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project' })
  const [rows] = await conn.query("SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers'")
  const providers = JSON.parse(rows[0].configValue)
  console.log('default_provider 键与 providers 数组现状：')
  const [d] = await conn.query("SELECT configValue FROM cron_config WHERE configKey='pan_crawl_default_provider'")
  console.log('default_provider =', d[0]?.configValue)
  for (const p of providers) {
    console.log(`  ${p.id} | ${p.type} | enabled=${p.isEnabled} | default=${p.isDefault} | priority=${p.priority}`)
  }
  await conn.end()
})().catch(e => { console.error('ERR:', e.message); process.exit(1) })
