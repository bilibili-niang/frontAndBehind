/** 验证 demo 写库结果 + 清理工具
 *  npx tsx ../.temp/verify-pipeline-db.ts           查询 demo 数据
 *  npx tsx ../.temp/verify-pipeline-db.ts --clean   清理 demo 数据
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

async function main() {
  const c = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  if (process.argv.includes('--clean')) {
    const [r]: any = await c.query(`DELETE FROM share WHERE taskId LIKE 'DEMO%'`)
    console.log(`已删除 demo 数据 ${r.affectedRows} 条`)
  } else {
    const [rows]: any = await c.query(
      `SELECT id, title, platform, url, extractCode, linkStatus, linkCheckReason, source, sourceType, taskId, searchQuery, createdAt,
              JSON_EXTRACT(tmdbMeta, '$.tmdbId') tmdbId,
              JSON_EXTRACT(tmdbMeta, '$.title') tmdbTitle,
              JSON_EXTRACT(tmdbMeta, '$.year') year,
              JSON_EXTRACT(tmdbMeta, '$.posterPath') posterPath
       FROM share WHERE url LIKE '%pan.xunlei.com/s/VMwnx%' OR taskId LIKE 'DEMO%'`
    )
    console.log(JSON.stringify(rows, null, 2))
    console.log(`共 ${rows.length} 条`)
  }
  await c.end()
}
void main().catch(e => { console.error(e?.message || e); process.exit(1) })
