/**
 * 作品重复卡收敛 dry-run 验证（只读，不落库）
 * 运行：cd backend/apps/crossPlatformBackend && NODE_ENV=local dotenv -e .env -- tsx ../../../.temp/item-dedup-dryrun.ts
 */
import { initDatabase } from '@/utils/database-check'
import { itemDedupService } from '@/service/Share/ItemDedupService'

async function main() {
  await initDatabase()
  console.log('=== dry-run: 全量前 100 条 t: 条目 ===')
  const all = await itemDedupService.run({ limit: 100, dryRun: true })
  console.log(JSON.stringify({
    scanned: all.scanned, merged: all.merged, skipped: all.skipped, failed: all.failed,
    sample: all.details.slice(0, 10)
  }, null, 2))

  console.log('\n=== dry-run: 诡秘之主相关 t: 条目（按 groupKey 查 id）===')
  const ShareItem = (await import('@/schema/share/ShareItem')).default
  const { Op } = await import('sequelize')
  const rows = await ShareItem.findAll({
    where: { groupKey: { [Op.like]: 't:诡秘之主%' } },
    attributes: ['id', 'groupKey', 'title'],
    raw: true
  }) as any[]
  if (rows.length) {
    const ids = rows.map((r) => String(r.id))
    const targeted = await itemDedupService.run({ itemIds: ids, dryRun: true })
    console.log(JSON.stringify({ targets: rows.map((r) => r.groupKey), ...targeted }, null, 2))
  } else {
    console.log('本地库无诡秘之主 t: 条目（本地与生产数据不同步，属正常）')
  }
  process.exit(0)
}

main().catch((e) => { console.error(e); process.exit(1) })
