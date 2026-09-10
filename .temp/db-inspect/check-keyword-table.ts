/**
 * 临时自测脚本：验证 pan_crawl_keyword 表数据
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/check-keyword-table.ts
 */
import fs from 'fs'
import path from 'path'

// 手动解析 .env.development（.temp 目录无法解析 backend 的 node_modules 中的 dotenv）
const envPath = path.resolve(__dirname, '../backend/apps/crossPlatformBackend/.env.development')
for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

async function main() {
  const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default

  // 1. 表是否存在 + 总记录数
  const [countResult] = await (seq as any).query('SELECT COUNT(*) as total FROM pan_crawl_keyword')
  console.log('=== pan_crawl_keyword 总记录数:', countResult[0]?.total)

  if (Number(countResult[0]?.total) === 0) {
    console.log('❌ 表无数据，关键词记录创建失败')
    process.exit(1)
  }

  // 2. 查看最近 10 条记录的关键字段（表列名为驼峰，与项目现有表风格一致）
  const [rows] = await (seq as any).query(`
    SELECT keyword, source, usedCount, searchCount, successCount, linkCount, importCount, status, lastUsedAt
    FROM pan_crawl_keyword
    ORDER BY createdAt DESC
    LIMIT 10
  `)
  console.log('=== 最近 10 条关键词记录:')
  for (const r of rows as any[]) {
    console.log(`  ${r.keyword} | source=${r.source} | used=${r.usedCount} | search=${r.searchCount} | success=${r.successCount} | link=${r.linkCount} | import=${r.importCount} | status=${r.status} | lastUsed=${r.lastUsedAt ? new Date(r.lastUsedAt).toISOString() : 'null'}`)
  }

  // 3. 模拟冷却查询：最近 7 天已用关键词
  const [cooldownRows] = await (seq as any).query(`
    SELECT normalizedKeyword FROM pan_crawl_keyword
    WHERE lastUsedAt >= NOW() - INTERVAL 7 DAY AND status = 'active' AND deletedAt IS NULL
  `)
  console.log('=== 冷却期内（7d）已用关键词数:', (cooldownRows as any[]).length)

  await seq.close()
  console.log('✅ 验证完成')
}

main().catch(err => {
  console.error('❌ 验证失败:', err?.message || err)
  process.exit(1)
})
