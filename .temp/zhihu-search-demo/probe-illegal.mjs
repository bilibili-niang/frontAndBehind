/**
 * illegal_request 采样（生产 122.51.117.18:23303）
 * 运行：node .temp/zhihu-search-demo/probe-illegal.mjs
 */
import mysql from '../../backend/node_modules/.pnpm/mysql2@3.22.5_@types+node@20.19.42/node_modules/mysql2/promise.js'

const conn = await mysql.createConnection({
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: 'mysql_azHdJz',
  database: 'admin_project',
  timezone: '+08:00',
  connectTimeout: 10000
})

const fmt = (rows) => rows.length ? JSON.stringify(rows, null, 2) : '(空)'

console.log('=== 1) 总数 + path=/ 占比 ===')
let [r] = await conn.query(`
  SELECT COUNT(*) total,
         SUM(path='/') root,
         SUM(path<>'/') other,
         ROUND(SUM(path='/')/COUNT(*)*100,1) pct
  FROM illegal_request
`)
console.log(fmt(r))

console.log('\n=== 2) path=/ 的 method 分布 ===')
;[r] = await conn.query(`
  SELECT method, COUNT(*) c
  FROM illegal_request WHERE path='/'
  GROUP BY method ORDER BY c DESC
`)
console.log(fmt(r))

console.log('\n=== 3) path=/ 的最近 10 天分布 ===')
;[r] = await conn.query(`
  SELECT DATE(createdAt) d, COUNT(*) c
  FROM illegal_request WHERE path='/'
  GROUP BY d ORDER BY d DESC LIMIT 10
`)
console.log(fmt(r))

console.log('\n=== 4) path=/ 的最近 5 条样本（看 ip/ua/headers） ===')
;[r] = await conn.query(`
  SELECT id, ip, method, path, statusCode, reason, userAgent, createdAt
  FROM illegal_request WHERE path='/'
  ORDER BY id DESC LIMIT 5
`)
console.log(fmt(r))

console.log('\n=== 5) 排除 / 后，path 出现频次 Top15 ===')
;[r] = await conn.query(`
  SELECT path, COUNT(*) c
  FROM illegal_request WHERE path<>'/'
  GROUP BY path ORDER BY c DESC LIMIT 15
`)
console.log(fmt(r))

console.log('\n=== 6) 所有 path 中，长度<=2 的频次（看是否仅 / 还是含 // 、/a 等） ===')
;[r] = await conn.query(`
  SELECT path, COUNT(*) c
  FROM illegal_request WHERE CHAR_LENGTH(path) <= 2
  GROUP BY path ORDER BY c DESC LIMIT 20
`)
console.log(fmt(r))

await conn.end()
