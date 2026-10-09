/** 验证刮削写点状态翻转：挑一条试跑数据跑 enrichShareNow，回读 metaMatchStatus。跑法同 import-run.mts。 */
import seq from '@/config/db'
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'

const db: any = (seq as any).default ?? seq
const Share = db.models.Share as any
const Op = (db as any).Sequelize.Op

// 挑一条 007 单文件（标题真实存在，TMDB 有 chance 命中）
const row = await Share.findOne({
  attributes: ['id', 'title', 'platform', 'metaMatchStatus', 'tmdbMeta'],
  where: { source: 'excel', title: { [Op.like]: '%金手指%' } },
  raw: true,
})
if (!row) {
  console.log('未找到目标行')
} else {
  console.log(`[前] ${row.title} | status=${row.metaMatchStatus} | tmdbMeta=${row.tmdbMeta ? '有' : 'null'}`)
  const meta = await tmdbMetaService.enrichShareNow(row.id)
  const fresh = await Share.findOne({ attributes: ['metaMatchStatus'], where: { id: row.id }, raw: true })
  console.log(`[后] tmdbMeta.title=${meta.title} notFound=${!!meta.notFound} | metaMatchStatus=${fresh?.metaMatchStatus}`)
}
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
