// 改后对照表：62 条全部
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))
const mysql = appRequire('mysql2/promise')

;(async () => {
  const conn = await mysql.createConnection({ host:'122.51.117.18', port:23303, user:'root', password:'mysql_azHdJz', database:'admin_project' })
  const [rows] = await conn.query(
    'SELECT id, title, manualMatch, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.tmdbId")) AS mid, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.title")) AS mtitle, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta, "$.year")) AS myear FROM share WHERE manualMatch = 1 AND deletedAt IS NULL ORDER BY title'
  )
  console.log('===== DB 当前 manualMatch=1 共 ' + rows.length + ' 条 =====')
  console.log('')
  for (const r of rows) {
    const flag = r.mid ? 'BIND' : 'CLEAR'
    console.log(`[${flag}] ${r.id} | title="${r.title}" | manualMatch=${r.manualMatch} | tmdbMeta=${r.mid ? r.mid + ' / ' + r.mtitle + ' (' + r.myear + ')' : 'NULL'}`)
  }
  await conn.end()
})().catch(e => { console.error(e.message); process.exit(1) })
