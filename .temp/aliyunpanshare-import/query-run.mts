/** 查最近导入的 source=excel 记录（验证入库与提取码拆分）。跑法同 import-run.mts。 */
import seq from '@/config/db'

const db: any = (seq as any).default ?? seq
const Share = db.models.Share as any
const rows = await Share.findAll({
  attributes: ['id', 'title', 'platform', 'url', 'extractCode', 'status', 'linkStatus', 'sourceType', 'searchQuery', 'createdAt'],
  where: { source: 'excel' },
  order: [['createdAt', 'DESC']],
  limit: 15,
  raw: true,
})
console.log(`source=excel 共 ${rows.length} 条（取前 15）:`)
for (const r of rows) {
  console.log(
    `  ${r.platform.padEnd(7)} | ${String(r.title).slice(0, 24).padEnd(24)} | code=${(r.extractCode ?? '-').padEnd(5)} | link=${r.linkStatus} | st=${r.status} | ${String(r.url).slice(0, 52)}`,
  )
  console.log(`    id=${r.id} | sq=${r.searchQuery}`)
}
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
