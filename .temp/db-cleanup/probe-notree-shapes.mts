/** 无树导入行的 fileTree 形态分布（只读）——定位「待检测」130 条卡住的原因 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const q = async (label: string, sql: string) => {
    const [r] = await conn.query(sql)
    console.log(label, JSON.stringify(r).slice(0, 900))
  }
  // 导入来源 + 无真树 + 未检测/异常 的行（即用户视图里的「待检测」死活该补的集合）
  await q('无树导入行形态分布:', `SELECT
    platform,
    CASE WHEN fileTree IS NULL THEN 'null'
         WHEN JSON_EXTRACT(fileTree,'$.noTreeProbedAt') IS NOT NULL THEN 'sentinel'
         ELSE 'object-no-tree' END shape,
    COUNT(*) n
    FROM share
    WHERE deletedAt IS NULL AND sourceType='import' AND linkStatus IN (0,3)
      AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)
    GROUP BY platform, shape ORDER BY n DESC`)
  await q('样例 object-no-tree:', `SELECT id, title, JSON_KEYS(fileTree) keys_, LEFT(JSON_EXTRACT(fileTree,'$.err'),80) err
    FROM share
    WHERE deletedAt IS NULL AND sourceType='import' AND linkStatus IN (0,3)
      AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.noTreeProbedAt') IS NULL
      AND NOT (JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL) LIMIT 3`)
  await conn.end()
}

void main()
