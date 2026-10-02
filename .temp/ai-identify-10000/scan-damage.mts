import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]

// 1. 我的管线写出的边（evidence.paths 首元素是对象）
const badEv = await q(`SELECT COUNT(*) n FROM share_item_map WHERE JSON_TYPE(JSON_EXTRACT(evidence,'$.paths[0]')) = 'OBJECT'`)
console.log('evidence 损坏的边:', badEv[0].n)
const badShares = await q(`SELECT COUNT(DISTINCT shareId) n FROM share_item_map WHERE JSON_TYPE(JSON_EXTRACT(evidence,'$.paths[0]')) = 'OBJECT'`)
console.log('  涉及资源:', badShares[0].n)

// 2. 这些边指向的 item：标题是「纯数字/纯数字.mp4」类垃圾
const junkItems = await q(`
  SELECT i.id, i.title, i.externalSource, i.externalId, COUNT(m.id) edges
  FROM share_item i JOIN share_item_map m ON m.itemId = i.id
  WHERE JSON_TYPE(JSON_EXTRACT(m.evidence,'$.paths[0]')) = 'OBJECT'
    AND REPLACE(LOWER(i.title), '\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub)$', '') REGEXP '^[0-9]{1,4}$'
  GROUP BY i.id, i.title, i.externalSource, i.externalId ORDER BY edges DESC LIMIT 15`)
console.log('纯数字名垃圾 item（示例 15）:')
for (const r of junkItems) console.log(`   ${String(r.title).slice(0,30)} [${r.externalSource}:${String(r.externalId).slice(0,12)}] edges=${r.edges}`)
const junkCount = await q(`
  SELECT COUNT(*) n FROM (
    SELECT i.id FROM share_item i JOIN share_item_map m ON m.itemId = i.id
    WHERE JSON_TYPE(JSON_EXTRACT(m.evidence,'$.paths[0]')) = 'OBJECT'
      AND REPLACE(LOWER(i.title), '\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub)$', '') REGEXP '^[0-9]{1,4}$'
    GROUP BY i.id) t`)
console.log('纯数字名垃圾 item 总数:', junkCount[0].n)

// 3. 涉及的 share 数（这些垃圾边的 shareId）
const junkEdges = await q(`
  SELECT COUNT(*) n, COUNT(DISTINCT m.shareId) shares FROM share_item_map m JOIN share_item i ON i.id = m.itemId
  WHERE JSON_TYPE(JSON_EXTRACT(m.evidence,'$.paths[0]')) = 'OBJECT'
    AND REPLACE(LOWER(i.title), '\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub)$', '') REGEXP '^[0-9]{1,4}$'`)
console.log('纯数字垃圾边:', junkEdges[0].n, '｜涉及资源:', junkEdges[0].shares)

// 4. 「分享目录名含作品信息但文件纯数字」的可重识别资源数（垃圾边所在 share 中，顶级目录名非纯数字）
const fixable = await q(`
  SELECT COUNT(DISTINCT m.shareId) n FROM share_item_map m JOIN share_item i ON i.id = m.itemId
  WHERE JSON_TYPE(JSON_EXTRACT(m.evidence,'$.paths[0]')) = 'OBJECT'
    AND REPLACE(LOWER(i.title), '\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub)$', '') REGEXP '^[0-9]{1,4}$'`)
console.log('待重识别资源数(同上):', fixable[0].n)
await conn.end()
