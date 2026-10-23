/**
 * 2-describe.mjs
 *
 * 临时探查：列全 share 表所有列，看 aiReview 三列在生产是否真存在、列名是啥
 */
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

const c = await mysql.createConnection({
  host: '122.51.117.18',
  port: 23303,
  user: 'root',
  password: 'mysql_azHdJz',
  database: 'admin_project',
  connectTimeout: 8000,
})

const [cols] = await c.query('SHOW FULL COLUMNS FROM share')
console.log('==> share 表全部列（' + cols.length + ' 列）')
for (const r of cols) {
  console.log(
    r.Field.padEnd(24),
    r.Type.padEnd(22),
    (r.Null === 'NO' ? 'NOT NULL' : 'NULL    '),
    (r.Default ?? '(none)').toString().padEnd(12),
    (r.Comment ?? '').slice(0, 60),
  )
}

console.log('\n==> 模糊匹配（字段名含 ai / review / match / tree / tmdb / meta / tag）')
for (const r of cols) {
  if (/ai|review|match|tree|tmdb|meta|tag|delete/i.test(r.Field)) {
    console.log(' ', r.Field, r.Type, r.Null, r.Default ?? '', r.Comment?.slice(0, 60) ?? '')
  }
}

await c.end()