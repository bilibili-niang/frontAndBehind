import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const bird = await q("SELECT COUNT(*) n FROM share_item WHERE externalSource='tmdb' AND externalId='1435431'")
console.log('1) bird5 垃圾条目:', bird[0].n === 0 ? '已删除 ✓' : `仍存在 ${bird[0].n} ✗`)
const broken = await q(`SELECT COUNT(*) n FROM share_item_map WHERE JSON_UNQUOTE(JSON_EXTRACT(evidence,'$.paths[0]')) = '[object Object]'`)
console.log('2) 损坏证据边:', broken[0].n === 0 ? '0 ✓' : `${broken[0].n} ✗`)
for (const [tag, sid] of [['碟中谍1-7','2a81c2df%'],['谍影重重1-5','bf136d98%'],['惊声尖笑1-5','bf2a18b8%']] as const) {
  const rows = await q(`SELECT i.title, i.externalSource, i.externalId, i.matchStatus FROM share_item_map m JOIN share_item i ON i.id=m.itemId WHERE m.shareId LIKE ? ORDER BY i.seasonNumber, i.title`, [sid])
  const matched = rows.filter(r => r.matchStatus === 'matched' && r.externalSource === 'tmdb')
  console.log(`3) ${tag}: 边${rows.length}（matched ${matched.length}）:`, matched.map(r => String(r.title).replace(/^碟中谍|^谍影重重|^惊声尖笑/, '')).join('、').slice(0, 90))
}
const junk = await q(`SELECT COUNT(DISTINCT i.id) n FROM share_item i JOIN share_item_map m ON m.itemId=i.id WHERE REPLACE(LOWER(i.title),'\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|rar|zip|pdf|epub|exe|apk)$','') REGEXP '^[0-9]{1,3}$'`)
console.log('4) 全库纯数字名条目（应为 0 或极少）:', junk[0].n)
const totals = await q(`SELECT (SELECT COUNT(*) FROM share_item) items, (SELECT COUNT(*) FROM share_item_map) edges, (SELECT COUNT(DISTINCT shareId) FROM share_item_map) shares`)
console.log('5) 现状: item', totals[0].items, '｜边', totals[0].edges, '｜有边资源', totals[0].shares)
await conn.end()
