import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire('P:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')

const txt = fs.readFileSync('P:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf8')
const env = Object.fromEntries(txt.split(/\r?\n/).filter(l => l && !l.startsWith('#') && l.includes('=')).map(l => {
  const i = l.indexOf('=')
  return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
}))

const conn = await mysql.createConnection({
  host: env.DATABASE_HOST,
  port: Number(env.DATABASE_PORT),
  user: env.USER_NAME,
  password: env.DATABASE_PASSWORD,
  database: env.DATABASE_NAME
})

const queries = {
  users: 'SELECT COUNT(*) total, SUM(status = 1) active FROM `user`',
  playRecent: "SELECT COUNT(*) rowCount, COUNT(DISTINCT userId) userCount, MIN(updatedAt) minAt, MAX(updatedAt) maxAt FROM userPlayHistory WHERE updatedAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)",
  playAll: 'SELECT COUNT(*) rowCount, MAX(updatedAt) maxAt FROM userPlayHistory',
  actionRecent: "SELECT COUNT(*) rowCount, COUNT(DISTINCT userId) userCount, MAX(createdAt) maxAt FROM blog_user_action WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)",
  commentRecent: "SELECT COUNT(*) rowCount, COUNT(DISTINCT authorId) userCount, MAX(createdAt) maxAt FROM blog_comment WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 30 DAY)"
}
for (const [name, sql] of Object.entries(queries)) {
  try {
    const [rows] = await conn.query(sql)
    console.log(name, JSON.stringify(rows[0]))
  } catch (e) {
    console.log(name, 'ERROR', e.message.slice(0, 200))
  }
}
await conn.end()
