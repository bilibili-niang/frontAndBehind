// 查任务入库 12 条
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))
const mysql = appRequire('mysql2/promise')

;(async () => {
  const conn = await mysql.createConnection({ host:'122.51.117.18', port:23303, user:'root', password:'mysql_azHdJz', database:'admin_project' })
  const [rows] = await conn.query(
    'SELECT id, title, searchQuery, platform, sourceType, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.title")) AS mt, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.year")) AS my, manualMatch, createdAt FROM share WHERE taskId = ? ORDER BY createdAt DESC',
    ['64560bce4d5341a4aef46365a569c6a6']
  )
  console.log('=== 任务入库 ' + rows.length + ' 条 ===')
  for (const r of rows) {
    const sqStr = typeof r.searchQuery === 'string' ? r.searchQuery.replace(/^\[|\]$/g, '').slice(0, 60) : ''
    console.log(r.id.slice(0,8) + ' | ' + r.title + ' | sq=' + sqStr + ' | plat=' + r.platform + ' | meta=' + (r.mt||'') + ' (' + (r.my||'') + ') | man=' + r.manualMatch)
  }
  await conn.end()
})().catch(e => { console.error(e.message); process.exit(1) })
