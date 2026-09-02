import mysql from 'file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root',
  password: process.env.DATABASE_PASSWORD || '', database: 'admin_project', connectTimeout: 8000,
  dateStrings: true
})
const [r] = await conn.query(
  `SELECT NOW() AS db_now, CONVERT_TZ(NOW(), @@session.time_zone, '+00:00') AS db_utc,
          updatedAt, TIMESTAMPDIFF(MINUTE, updatedAt, NOW()) AS min_age
   FROM pan_crawl_task WHERE id='e108e90cd7a347d0ba307adc98b43e30'`
)
console.log(JSON.stringify(r[0], null, 2))
const [tz] = await conn.query(`SELECT @@global.time_zone AS g, @@session.time_zone AS s`)
console.log('mysql tz:', JSON.stringify(tz[0]))
await conn.end()
