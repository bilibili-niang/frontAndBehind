/** 附属查询：生产无树队列构成（平台分布/纯NULL vs tree=null/链接类型，只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
})
const NOTREE = `deletedAt IS NULL AND linkStatus IN (0,1) AND (fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') = CAST('null' AS JSON))`
const [byPlatform] = await conn.query(`SELECT platform, linkStatus, COUNT(*) AS n FROM share WHERE ${NOTREE} GROUP BY platform, linkStatus ORDER BY n DESC LIMIT 15`)
console.log('=== 无树 17697 按平台×链况 ===')
for (const r of byPlatform as any[]) console.log(`- ${r.platform} linkStatus=${r.linkStatus}: ${r.n}`)
const [nullSplit] = await conn.query(
  `SELECT SUM(fileTree IS NULL) AS pureNull, SUM(fileTree IS NOT NULL) AS treeNullJson FROM share WHERE ${NOTREE}`
)
console.log(`=== 无树细分 ===`)
console.log(`- 从未探测（fileTree 纯 NULL）: ${(nullSplit as any)[0].pureNull}`)
console.log(`- 探测过无树（tree=JSON null）: ${(nullSplit as any)[0].treeNullJson}`)
const [oldest] = await conn.query(`SELECT MIN(createdAt) AS oldest, MAX(createdAt) AS newest FROM share WHERE ${NOTREE}`)
console.log(`- 队列资源创建时间跨度: ${String((oldest as any)[0].oldest).slice(0, 10)} ~ ${String((oldest as any)[0].newest).slice(0, 10)}`)
await conn.end()
