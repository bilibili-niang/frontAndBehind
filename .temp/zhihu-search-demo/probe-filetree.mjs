import mysql from '../../backend/node_modules/.pnpm/mysql2@3.22.5_@types+node@20.19.42/node_modules/mysql2/promise.js'
const conn = await mysql.createConnection({
  host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz',
  database: 'admin_project', timezone: '+08:00', connectTimeout: 10000
})
const q = async (label, sql) => {
  const [r] = await conn.query(sql)
  console.log(`\n=== ${label} ===`)
  console.log(JSON.stringify(r, null, 1))
}
await q('爬取来源上架总量 + 有文件树比例', `
  SELECT COUNT(*) total,
         SUM(fileTree IS NOT NULL AND fileTree->'$.tree' IS NOT NULL) hasTree,
         SUM(JSON_EXTRACT(fileTree,'$.tree') IS NULL) noTree
  FROM share WHERE sourceType='crawl' AND deletedAt IS NULL AND status=0`)
await q('无树资源平台分布', `
  SELECT platform, COUNT(*) c FROM share
  WHERE sourceType='crawl' AND deletedAt IS NULL AND status=0
    AND (fileTree IS NULL OR JSON_EXTRACT(fileTree,'$.tree') IS NULL)
  GROUP BY platform ORDER BY c DESC`)
await q('无树且缺码（百度典型）', `
  SELECT platform, COUNT(*) c FROM share
  WHERE sourceType='crawl' AND deletedAt IS NULL AND status=0
    AND (fileTree IS NULL OR JSON_EXTRACT(fileTree,'$.tree') IS NULL)
    AND (extractCode IS NULL OR extractCode='')
  GROUP BY platform ORDER BY c DESC`)
await q('有无 TMDB meta 分布', `
  SELECT SUM(tmdbMeta IS NOT NULL AND JSON_EXTRACT(tmdbMeta,'$.notFound')<>TRUE) hasMeta,
         COUNT(*) total
  FROM share WHERE sourceType='crawl' AND deletedAt IS NULL AND status=0`)
await conn.end()
