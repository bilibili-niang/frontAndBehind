/** 临时自测脚本：直接调用 KeywordRepository 方法验证 update 逻辑 */
import fs from 'fs'
import path from 'path'

const envPath = path.resolve(__dirname, '../backend/apps/crossPlatformBackend/.env.development')
for (const line of fs.readFileSync(envPath, 'utf-8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

async function main() {
  const seq = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
  const KeywordRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/KeywordRepository')).default
  const repo = new KeywordRepository()

  // 1. findOrCreate 幂等验证
  const { keyword: kw, created } = await repo.findOrCreate('自测临时关键词XYZ', 'manual', 'test')
  console.log('1. findOrCreate created =', created, '| id =', kw.id)

  // 2. updateLastUsed
  await repo.updateLastUsed(kw.id, 'test-task-123')
  console.log('2. updateLastUsed 成功')

  // 3. updateStats
  await repo.updateStats(kw.id, { searchCount: 1, successCount: 1, linkCount: 5, importCount: 2 })
  console.log('3. updateStats 成功')

  // 4. 回读验证
  const after = await repo.findById(kw.id)
  const a: any = after
  console.log('4. 回读:', JSON.stringify({
    usedCount: a?.usedCount, searchCount: a?.searchCount,
    successCount: a?.successCount, linkCount: a?.linkCount,
    importCount: a?.importCount, lastUsedAt: a?.lastUsedAt, lastTaskId: a?.lastTaskId
  }))

  // 5. 冷却查询验证
  const recent = await repo.findRecentUsed(7)
  console.log('5. findRecentUsed(7d) 含规范化词:', recent.has('自测临时关键词xyz'.replace(/\s+/g, '')), '| 总数:', recent.size)

  // 6. checkAndDisable（构造 3 次搜索 0 成功 → 应禁用）
  await repo.updateStats(kw.id, { searchCount: 2, successCount: -1 })
  await repo.checkAndDisable(kw.id)
  const disabled = await repo.findById(kw.id)
  console.log('6. checkAndDisable 后 status =', (disabled as any)?.status, '| reason =', (disabled as any)?.disabledReason)

  await seq.close()
  console.log('✅ 全部验证完成')
}

main().catch(err => {
  console.error('❌ 失败:', err?.message || err)
  process.exit(1)
})
