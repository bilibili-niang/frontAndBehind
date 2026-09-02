import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000,
  dateStrings: true
})
await conn.query(`SET GLOBAL log_output='TABLE'`)
await conn.query(`SET GLOBAL general_log='ON'`)
console.log('general_log ON, watching 75s for UPDATE pan_crawl_task ...')
const t0 = Date.now()
let hits = []
while (Date.now() - t0 < 75000) {
  await new Promise(r => setTimeout(r, 15000))
  const [rows] = await conn.query(
    `SELECT event_time, user_host, thread_id, argument FROM mysql.general_log
     WHERE command_type='Query' AND argument LIKE '%pan_crawl_task%' AND argument LIKE '%UPDATE%'
       AND event_time > NOW() - INTERVAL 80 SECOND`
  )
  for (const r of rows) hits.push(r)
  const [snap] = await conn.query(
    `SELECT updatedAt, TIMESTAMPDIFF(SECOND, CONCAT(updatedAt,' '), NOW()) AS raw_diff FROM pan_crawl_task WHERE id='e108e90cd7a347d0ba307adc98b43e30'`
  )
  console.log(`t+${Math.round((Date.now()-t0)/1000)}s updatedAt=${snap[0]?.updatedAt}`)
}
await conn.query(`SET GLOBAL general_log='OFF'`)
console.log('\n===== captured UPDATE statements =====')
const seen = new Set()
for (const h of hits) {
  const key = h.argument.slice(0, 120)
  if (seen.has(key)) continue
  seen.add(key)
  console.log(`[${h.event_time}] thread=${h.thread_id} ${h.argument.slice(0, 300)}`)
}
if (!hits.length) console.log('(none in window)')
await conn.end()
