import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const BAD = "JSON_UNQUOTE(JSON_EXTRACT(m.evidence,'$.paths[0]')) = '[object Object]'"

const badEv = await q(`SELECT COUNT(*) n, COUNT(DISTINCT m.shareId) shares FROM share_item_map m WHERE ${BAD}`)
console.log('evidence 损坏边:', badEv[0].n, '｜涉及资源:', badEv[0].shares)

const junk = await q(`
  SELECT COUNT(DISTINCT i.id) items, COUNT(*) edges, COUNT(DISTINCT m.shareId) shares
  FROM share_item_map m JOIN share_item i ON i.id = m.itemId
  WHERE ${BAD}
    AND REPLACE(LOWER(i.title), '\.\(?(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub|exe|apk)\)?$', '') REGEXP '^[0-9]{1,4}$'`)
console.log('纯数字名垃圾：item', junk[0].items, '｜边', junk[0].edges, '｜资源', junk[0].shares)

// 损坏但 item 不是纯数字名的边（title 有信息量，evidence 可修复保边）
const okTitle = await q(`
  SELECT COUNT(*) edges, COUNT(DISTINCT m.shareId) shares FROM share_item_map m JOIN share_item i ON i.id = m.itemId
  WHERE ${BAD}
    AND NOT (REPLACE(LOWER(i.title), '\.\(?(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub|exe|apk)\)?$', '') REGEXP '^[0-9]{1,4}$')`)
console.log('可修复 evidence 的正常标题边:', okTitle[0].edges, '｜资源', okTitle[0].shares)

// 样本：垃圾 item 分布
const sample = await q(`
  SELECT i.title, i.externalSource, i.externalId, i.year, COUNT(*) edges FROM share_item_map m JOIN share_item i ON i.id = m.itemId
  WHERE ${BAD}
    AND REPLACE(LOWER(i.title), '\.\(?(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub|exe|apk)\)?$', '') REGEXP '^[0-9]{1,4}$'
  GROUP BY i.id ORDER BY edges DESC LIMIT 10`)
for (const s of sample) console.log(`   垃圾item: ${String(s.title).slice(0,26)} → ${s.externalSource}:${String(s.externalId).slice(0,14)} (${s.year}) edges=${s.edges}`)
await conn.end()
