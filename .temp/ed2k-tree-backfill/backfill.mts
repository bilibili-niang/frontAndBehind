/**
 * ed2k 磁力资源存量树回填（2026-10-04）：MAGNET 平台 + ed2k 链接 + 无真树 → 链接内嵌
 * 元数据直接合成 fileTree（零网络）。只处理可解析行；畸形链接跳过并记录。
 * 先跑备份（mysqldump MAGNET 行）再执行；回滚 = 恢复备份或按本脚本记录的 id 清 fileTree。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/ed2k-tree-backfill/backfill.mts [--dry]
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })
const DRY = process.argv.includes('--dry')

async function main() {
  const { synthesizeEd2kFileTree } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareFileTreeService/ed2kTree')
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id, title, url FROM share
    WHERE deletedAt IS NULL AND platform='MAGNET' AND url LIKE 'ed2k://%'
    AND NOT (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`)
  const items = rows as any[]
  console.log(`待回填 ${items.length} 条${DRY ? '（DRY）' : ''}`)
  let updated = 0, skipped = 0, multi = 0
  for (const it of items) {
    const synthesized = synthesizeEd2kFileTree(String(it.url), String(it.title))
    if (!synthesized) { skipped++; continue }
    if (synthesized.fileCount > 1) multi++
    if (!DRY) {
      await conn.query(`UPDATE share SET fileTree=? WHERE id=?`, [JSON.stringify(synthesized), it.id])
    }
    updated++
  }
  console.log(`完成：合成 ${updated}（多文件 ${multi}）| 畸形跳过 ${skipped}`)
  const [after] = await conn.query(`SELECT COUNT(*) n FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL`)
  console.log('MAGNET 有树总数:', JSON.stringify(after))
  await conn.end()
}

void main()
