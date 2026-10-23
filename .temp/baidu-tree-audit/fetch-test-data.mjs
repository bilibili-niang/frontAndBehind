// 不依赖 tsx / 任何子进程，直接 node 跑
import { createRequire } from 'module'
const require = createRequire('Z:/frontAndBehind/backend/package.json')
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project' })
const [rows] = await conn.query(
  `SELECT id, url, extractCode AS code, linkCheckReason AS reason, linkCheckedAt
   FROM share WHERE platform='BAIDU' AND extractCode IS NOT NULL AND extractCode != ''
     AND (linkCheckReason LIKE '%shareid%' OR linkCheckReason LIKE '%Z_DATA%' OR linkCheckReason LIKE '%探测异常%')
   ORDER BY linkCheckedAt DESC LIMIT 8`,
)
console.log('FAIL_SAMPLES=' + rows.length)
for (const r of rows) console.log([r.id, r.url, r.code, String(r.reason||'').slice(0,60)].join('\t'))
const [ok] = await conn.query(
  `SELECT id, url, extractCode AS code FROM share WHERE platform='BAIDU' AND extractCode IS NOT NULL AND extractCode != ''
     AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.fileCount') > 0 ORDER BY linkCheckedAt DESC LIMIT 3`,
)
console.log('OK_SAMPLES=' + ok.length)
for (const r of ok) console.log([r.id, r.url, r.code].join('\t'))
await conn.end()
