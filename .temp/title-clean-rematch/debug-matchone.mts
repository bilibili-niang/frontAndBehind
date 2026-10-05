/** itemAutoMatch 单条调试：看 buildQueries 与 searchAll 的真实行为 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { itemAutoMatchService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemAutoMatchService')
  const { default: ShareItem } = await import('../../backend/apps/crossPlatformBackend/src/schema/share/ShareItem')
  const { Op } = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default.constructor.Op ?? {}
  const seqOp = (await import('../../backend/apps/crossPlatformBackend/src/config/db')).default
  void seqOp
  const items = await ShareItem.findAll({
    where: { matchStatus: 'pending', kind: { [Symbol.for('Op.in')]: ['movie', 'tv'] } },
    attributes: ['id', 'title', 'kind', 'seasonNumber'],
    limit: 3,
    raw: true
  })
  console.log('样本:', items.map(i => i.title))
  // 直接暴露内部：跑一次 runBatch(batchSize=3) 会发生什么——但那会写库！
  // 改为手动复刻 matchOne 的查询构建：
  const svc = itemAutoMatchService as any
  for (const it of items) {
    const queries = svc.buildQueries ? svc.buildQueries(it.title) : 'buildQueries 不存在'
    console.log(`"${String(it.title).slice(0, 30)}" → queries=`, queries)
  }
  process.exit(0)
}

void main()
