/**
 * 从本地库选测试样本：BAIDU 平台、有码、曾因"缺 shareid/uk"或 Z_DATA_ERROR 失败
 * 输出格式：url code id
 */
import mysql from 'mysql2/promise'
import * as fs from 'fs'

const conn = await mysql.createConnection({
  host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project',
})

const [rows] = await conn.query<any[]>(
  `SELECT id, url, extractCode AS code, linkCheckReason AS reason, linkCheckedAt
   FROM share
   WHERE platform='BAIDU' AND extractCode IS NOT NULL AND extractCode != ''
     AND (linkCheckReason LIKE '%shareid%' OR linkCheckReason LIKE '%Z_DATA%' OR linkCheckReason LIKE '%探测异常%')
   ORDER BY linkCheckedAt DESC LIMIT 8`,
)

console.log(`== 失败样本 ${rows.length} 条 ==`)
for (const r of rows) {
  console.log(`${r.id}\t${r.url}\t${r.code}\t${(r.reason || '').slice(0, 60)}`)
}

// 也取 3 条"成功建树"的有码样本做对照
const [ok] = await conn.query<any[]>(
  `SELECT id, url, extractCode AS code
   FROM share
   WHERE platform='BAIDU' AND extractCode IS NOT NULL AND extractCode != ''
     AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree, '$.fileCount') > 0
   ORDER BY linkCheckedAt DESC LIMIT 3`,
)
console.log(`\n== 历史成功样本 ${ok.length} 条（对照）==`)
for (const r of ok) {
  console.log(`${r.id}\t${r.url}\t${r.code}`)
}

await conn.end()
