/** 一锤定音：行级条件判定 + 连接实例身份 + 同连接 COUNT（只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const id = '989e9a05e9d24319ba8be2c046c0597c'
const host = await conn.query(`SELECT @@hostname AS h, DATABASE() AS d, CONNECTION_ID() AS c`)
console.log(`连接实例: hostname=${host[0][0].h} db=${host[0][0].d} connId=${host[0][0].c}`)
const row = await conn.query(
  `SELECT id, deletedAt, linkStatus,
    (deletedAt IS NULL) AS cond_notDeleted,
    (linkStatus IN (0,1)) AS cond_linkOk,
    (JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL) AS cond_sentinel
   FROM share WHERE id = ?`, [id])
console.log(`行条件判定: ${JSON.stringify(row[0][0])}`)
const inSet = await conn.query(
  `SELECT COUNT(*) AS n FROM share
   WHERE deletedAt IS NULL AND linkStatus IN (0,1)
     AND JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL AND id = ?`, [id])
console.log(`该行在哨兵 COUNT 集合内: ${(inSet[0] as any)[0].n}`)
const total = await conn.query(
  `SELECT COUNT(*) AS n FROM share
   WHERE deletedAt IS NULL AND linkStatus IN (0,1)
     AND JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL`)
console.log(`哨兵总数: ${(total[0] as any)[0].n}`)
const newest = await conn.query(
  `SELECT id, createdAt FROM share
   WHERE deletedAt IS NULL AND linkStatus IN (0,1)
     AND JSON_EXTRACT(fileTree, '$.noTreeProbedAt') IS NOT NULL
   ORDER BY STR_TO_DATE(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.noTreeProbedAt')), '%Y-%m-%dT%H:%i:%s.%fZ') DESC LIMIT 3`)
console.log(`哨兵最新 3 行:`)
for (const r of newest[0] as any[]) console.log(`  - ${r.id.slice(0, 8)} createdAt=${String(r.createdAt).slice(0, 19)}`)
await conn.end()
