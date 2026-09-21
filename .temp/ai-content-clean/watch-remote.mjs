// 远程库实时观察：新爬取资源的 kind 路由写入验证 + 伪影片行状态
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve('backend/apps/crossPlatformBackend/package.json'))
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', connectTimeout: 15000
})

// 1. 新列是否已被补（apply 还没跑，预期：未建）
const [cols] = await conn.query(`SELECT COLUMN_NAME FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA='admin_project' AND TABLE_NAME='share_film'
  AND COLUMN_NAME IN ('contentTypeSource','contentConfidence','extraMeta')`)
console.log('三列状态：', cols.length ? cols.map(c => c.COLUMN_NAME).join('/') : '未建（apply 未跑，符合预期）')

// 2. 部署后（13:50 起）新爬取的资源量
const [[fresh]] = await conn.query(`SELECT COUNT(*) AS n FROM share WHERE createdAt >= '2026-09-20 13:50:00'`)
console.log(`部署后新爬取 share：${fresh.n} 条`)

// 3. 新爬取资源的 works film 行 mediaType 分布（kind 路由生效证据：应出现非 movie 枚举）
const [newWorks] = await conn.query(`SELECT f.mediaType, COUNT(DISTINCT f.id) AS films
  FROM share_film_map m
  JOIN share s ON s.id = m.shareId AND s.createdAt >= '2026-09-20 13:50:00'
  JOIN share_film f ON f.id = m.filmId
  GROUP BY f.mediaType ORDER BY films DESC`)
console.log('部署后新资源关联的 film 行 mediaType 分布：')
for (const r of newWorks) console.log(`  ${r.mediaType}: ${r.films}`)

// 4. 全库伪影片行分布快照（与 16:16 基线 movie=1265/tv=442/game=82 对比）
const [dist] = await conn.query(`SELECT mediaType, COUNT(*) AS n FROM share_film WHERE tmdbId <= 0 GROUP BY mediaType ORDER BY n DESC`)
console.log('伪影片行当前分布：', dist.map(r => `${r.mediaType}=${r.n}`).join(' '))

// 5. 当前连接数（看有没有别的会话在写）
const [[connCnt]] = await conn.query(`SHOW STATUS LIKE 'Threads_connected'`)
console.log('当前连接数：', connCnt.Value)

await conn.end()
