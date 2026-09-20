// 远程库（线上 23303）只读核验：三列状态 + 伪影片行分布 + 边对账
import { createRequire } from 'node:module'
const require = createRequire(path.resolve('backend/apps/crossPlatformBackend/package.json'))
import path from 'node:path'
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', connectTimeout: 15000
})

const [cols] = await conn.query(`SELECT COLUMN_NAME FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA='admin_project' AND TABLE_NAME='share_film'
  AND COLUMN_NAME IN ('contentTypeSource','contentConfidence','extraMeta')`)
console.log('三新列状态：', cols.length ? cols.map(c => c.COLUMN_NAME).join(' / ') : '均未建（部署未 sync？）')

const [[edge]] = await conn.query(`SELECT
  COUNT(*) AS total,
  SUM(f.tmdbId > 0) AS positive,
  SUM(f.tmdbId <= 0) AS pseudo
  FROM share_film_map m JOIN share_film f ON f.id = m.filmId`)
console.log(`边对账：总数=${edge.total} 正边=${edge.positive} 伪影片边=${edge.pseudo}`)

const [dist] = await conn.query(`SELECT mediaType, COUNT(*) AS n FROM share_film
  WHERE tmdbId <= 0 GROUP BY mediaType ORDER BY n DESC`)
console.log('伪影片行 mediaType 分布（线上现状）：')
for (const r of dist) console.log(`  ${r.mediaType} = ${r.n}`)

const [[src]] = await conn.query(`SELECT
  SUM(contentTypeSource IS NOT NULL) AS judged,
  COUNT(*) AS total FROM share_film WHERE tmdbId <= 0`)
console.log(`已带判定标记的伪影片行：${src.judged} / ${src.total}`)

await conn.end()
