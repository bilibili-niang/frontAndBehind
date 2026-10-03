/**
 * shareService.list 进程内分段计时（2026-10-04，只读）：
 * 绕过 HTTP/CF 隧道，量化 service 层各部分耗时——paginate(findAndCountAll=COUNT+SELECT 两条)
 * 与 tags 批查各占多少，对照 mysql2 直连（probe.mts ~100ms）定位 Sequelize/连接池开销。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/share-list-perf/probe-service.mts
 */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
process.env.NODE_ENV = 'development'
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const { default: ShareService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService')
  const { default: ShareRepository } = await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository')
  const { shareTagService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareTagService')
  const { default: seq } = await import('../../backend/apps/crossPlatformBackend/src/config/db')

  const Op = (seq.constructor as any).Op
  const svc = new ShareService()
  const repo = new ShareRepository()

  const tWarm = performance.now()
  await seq.authenticate()
  console.log(`连接池建立: ${Math.round(performance.now() - tWarm)}ms`)

  for (let i = 1; i <= 3; i++) {
    let t0 = performance.now()
    const page = await repo.paginate(
      { current: 1, size: 20 },
      {
        where: { sourceType: { [Op.in]: ['crawl', 'import'] } },
        order: [['createdAt', 'DESC'], ['id', 'ASC']],
        attributes: { exclude: ['fileTree'] }
      }
    )
    const tPaginate = Math.round(performance.now() - t0)

    t0 = performance.now()
    await shareTagService.getTagsForShares((page.records as any[]).map(r => r.id))
    const tTags = Math.round(performance.now() - t0)

    t0 = performance.now()
    await svc.list({ current: 1, size: 20, withDeleted: true })
    const tFull = Math.round(performance.now() - t0)

    console.log(`第${i}次: paginate(findAndCountAll)=${tPaginate}ms + tags=${tTags}ms | 完整 list=${tFull}ms`)
  }

  await seq.close()
  console.log('结束（只读）')
}

void main()
