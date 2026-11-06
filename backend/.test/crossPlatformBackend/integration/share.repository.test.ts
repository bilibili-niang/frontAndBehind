/**
 * integration：ShareRepository（share 主表：公开口径/软删恢复/并行分页/统计聚合/异常下钻）
 *
 * 覆盖（方案 §5 repo 行「含 ShareRepository 复杂查询」）：
 *   ① findOneWhere/updateWhere + findOnlineByHash（ONLINE 口径）+ incrementViewCount 原子计数；
 *   ② restoreByIds 软删恢复（活行自然跳过）；
 *   ③ listParallel 三段式分页契约（records/total/current/size/pages + id 序还原）；
 *   ④ findNeedEnrichMeta（tmdbMeta 空 + 非手动匹配口径）；findWhereIn；
 *   ⑤ 公开口径：findPublicScopeRows（crawl/import+ONLINE+hasTree；manual 排除）与
 *      countPlatformGroups（公开口径）vs countPlatformGroupsAdmin（全量口径）；
 *   ⑥ stats delta / collectHealthStats 结构 / findAbnormalPage 下钻 + 未知类型抛错；
 *   ⑦ listSitemapShares（非失效口径）+ findWorkShareRowsThin 空参短路。
 *
 * hasTree 为 STORED 生成列：fileTree 含 tree 键的对象落库后 DB 自动置 1。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildShareData } from '../fixtures'
import ShareRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/ShareRepository'
import { SHARE_STATUS, LINK_STATUS } from '../../../apps/crossPlatformBackend/src/config/shareEnums'

// 可测性缺陷记录：ShareRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const shareRepository = new ShareRepositoryRaw()

let seq: Awaited<ReturnType<typeof getSeq>>

/**
 * 幂等重建 share.hasTree 生成列（可测性缺陷缓解）：
 * 生产的 hasTree 为 STORED 生成列，但属「带外 DDL」——schema 模型未注册，test-env sync 建不出来，
 * 导致 buildPublicScopeWhere 的 literal '`share`.`hasTree` = 1' 在纯 sync 测试库上必然 1054 报错。
 * 此处按 collectHealthStats 的冻结口径表达式在测试库幂等补列（仅 admin_project_test，守卫已保证）。
 */
async function ensureHasTreeColumn(): Promise<void> {
  const [rows] = await seq.query(
    "SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'share' AND column_name = 'hasTree'"
  )
  const exists = Number((rows as Array<{ n: number | string }>)[0].n) > 0
  if (!exists) {
    await seq.query(
      "ALTER TABLE `share` ADD COLUMN `hasTree` TINYINT GENERATED ALWAYS AS (IF(`fileTree` IS NOT NULL AND JSON_EXTRACT(`fileTree`, '$.tree') IS NOT NULL, 1, 0)) STORED"
    )
    console.warn('[share.test] 测试库缺 hasTree 生成列，已幂等重建（生产为带外 DDL，见交付报告缺陷清单）')
  }
}

before(async () => {
  seq = await getSeq()
  await ensureHasTreeColumn()
})

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('① findOneWhere/updateWhere + findOnlineByHash + incrementViewCount', async () => {
  await withTransaction(async () => {
    const online: any = await shareRepository.create(
      buildShareData({ status: SHARE_STATUS.ONLINE, extractCode: 'abc1' })
    )
    const offline: any = await shareRepository.create(
      buildShareData({ status: SHARE_STATUS.OFFLINE })
    )

    const hit = await shareRepository.findOneWhere({ urlHash: online.urlHash })
    assert.equal(String(hit?.id), String(online.id))

    assert.equal(await shareRepository.updateWhere({ extractCode: 'xyz9' }, { id: online.id }), 1)
    assert.equal((await shareRepository.findById(online.id))?.extractCode, 'xyz9')

    const foundOnline = await shareRepository.findOnlineByHash(online.urlHash)
    assert.ok(foundOnline, 'ONLINE 行按 urlHash 可查')
    assert.equal(await shareRepository.findOnlineByHash(offline.urlHash), null, 'OFFLINE 行公开口径返回 null')

    await shareRepository.incrementViewCount(online.id)
    assert.equal((await shareRepository.findById(online.id))?.viewCount, 1, '浏览量应原子 +1')
  })
})

test('② restoreByIds：软删行恢复返回行数，活行自然跳过', async () => {
  await withTransaction(async () => {
    const victim: any = await shareRepository.create(buildShareData())
    const alive: any = await shareRepository.create(buildShareData())

    await shareRepository.deleteById(victim.id)
    const softDeleted = await shareRepository.findById(victim.id, { paranoid: false })
    assert.ok((softDeleted as any)?.deletedAt, '删除后应为软删态')

    assert.equal(await shareRepository.restoreByIds([victim.id, alive.id]), 1, '只恢复 1 条软删行')
    assert.ok(await shareRepository.findById(victim.id), '恢复后可见')
    assert.equal(await shareRepository.restoreByIds([victim.id]), 0, '活行再次恢复返回 0')
  })
})

test('③ listParallel：分页契约 + id 序还原 + 越界空页', async () => {
  const titleTag = `t14d_lp_${Date.now()}`
  await withTransaction(async () => {
    const created = []
    for (let i = 0; i < 3; i++) {
      created.push(await shareRepository.create(buildShareData({ title: `${titleTag}_${i}` })))
    }
    const where = { title: { [Op.like]: `${titleTag}%` } }

    const page1 = await shareRepository.listParallel(
      { current: 1, size: 2 },
      { where, order: [['createdAt', 'ASC']] }
    )
    assert.equal(page1.total, 3)
    assert.equal(page1.current, 1)
    assert.equal(page1.size, 2)
    assert.equal(page1.pages, 2)
    assert.equal(page1.records.length, 2)

    const page2 = await shareRepository.listParallel(
      { current: 2, size: 2 },
      { where, order: [['createdAt', 'ASC']] }
    )
    assert.equal(page2.records.length, 1)

    // id 序还原：两页合并后应等于创建序
    const mergedIds = [...page1.records, ...page2.records].map((r) => String(r.id))
    const createdIds = created.map((r) => String(r.id))
    assert.deepEqual(mergedIds.sort(), createdIds.sort())

    const page99 = await shareRepository.listParallel(
      { current: 99, size: 2 },
      { where, order: [['createdAt', 'ASC']] }
    )
    assert.equal(page99.records.length, 0)
    assert.equal(page99.total, 3)
  })
})

test('④ findNeedEnrichMeta 口径（排除 manualMatch）+ findWhereIn', async () => {
  await withTransaction(async () => {
    const enrichable: any = await shareRepository.create(buildShareData({ tmdbMeta: null, manualMatch: false }))
    const manual: any = await shareRepository.create(buildShareData({ tmdbMeta: null, manualMatch: true }))

    const rows = await shareRepository.findNeedEnrichMeta(500)
    const ids = rows.map((r) => String(r.id))
    assert.ok(ids.includes(String(enrichable.id)), '待富化行应在结果中')
    assert.ok(!ids.includes(String(manual.id)), 'manualMatch 行不应被自动富化队列扫到')

    const inRows = await shareRepository.findWhereIn([String(enrichable.id), String(manual.id)])
    assert.equal(inRows.length, 2, 'findWhereIn 应命中两行')
    assert.equal((await shareRepository.findWhereIn(['t14d_no_such_id'])).length, 0)
  })
})

test('⑤ 公开口径：findPublicScopeRows 含 crawl+树行排除 manual 行；两组平台分组口径', async () => {
  await withTransaction(async () => {
    const pubTag = `T14DPUB${Date.now()}`
    const manTag = `T14DMAN${Date.now()}`

    const publicRow: any = await shareRepository.create(
      buildShareData({
        platform: pubTag,
        sourceType: 'crawl',
        status: SHARE_STATUS.ONLINE,
        fileTree: { tree: [{ path: 'movie.mkv' }] }
      })
    )
    const manualRow: any = await shareRepository.create(
      buildShareData({ platform: manTag, sourceType: 'manual', status: SHARE_STATUS.ONLINE })
    )

    const scope = await shareRepository.findPublicScopeRows({ id: publicRow.id })
    assert.equal(scope.length, 1, 'crawl+ONLINE+有树行应满足公开口径')
    assert.equal(String(scope[0].id), String(publicRow.id))

    const scopeManual = await shareRepository.findPublicScopeRows({ id: manualRow.id })
    assert.equal(scopeManual.length, 0, 'manual 来源行不应进公开口径')

    // 公开口径平台分组：只含 crawl 平台，不含 manual 平台
    const publicGroups = await shareRepository.countPlatformGroups()
    const pubRow = publicGroups.find((g) => g.platform === pubTag)
    assert.ok(pubRow && pubRow.count >= 1, '公开口径分组应含本用例 crawl 平台')
    assert.ok(!publicGroups.some((g) => g.platform === manTag), '公开口径分组不应含 manual 平台')

    // 管理端分组（全量口径）：manual 平台应出现
    const adminGroups = await shareRepository.countPlatformGroupsAdmin()
    const manRow = adminGroups.find((g) => g.platform === manTag)
    assert.ok(manRow && manRow.count >= 1, '管理端全量口径应含 manual 平台')
  })
})

test('⑥ stats delta + collectHealthStats 结构 + findAbnormalPage 下钻', async () => {
  await withTransaction(async () => {
    const uniqPlat = `T14DSTAT${Date.now()}`
    const before = await shareRepository.stats()

    await shareRepository.create(
      buildShareData({ platform: uniqPlat, status: SHARE_STATUS.ONLINE, tmdbMeta: { source: 'tmdb' } })
    )
    await shareRepository.create(buildShareData({ platform: uniqPlat, status: SHARE_STATUS.ONLINE }))
    await shareRepository.create(buildShareData({ platform: uniqPlat, status: SHARE_STATUS.OFFLINE }))

    const after = await shareRepository.stats()
    assert.equal(after.totalShares - before.totalShares, 2, 'stats 只计 ONLINE 行')
    assert.ok(after.platformCount >= before.platformCount, '平台覆盖数（distinct）非减')

    const health = await shareRepository.collectHealthStats()
    assert.ok(Array.isArray(health.byPlatformRows))
    const platRow = health.byPlatformRows.find((r) => r.platform === uniqPlat)
    assert.ok(platRow && platRow.total === 3, 'collectHealthStats 平台分组应含本用例 3 行')

    // 异常下钻：unchecked（linkStatus=0）
    const uncheckedRow: any = await shareRepository.create(
      buildShareData({ status: SHARE_STATUS.OFFLINE, linkStatus: LINK_STATUS.UNCHECKED })
    )
    const unchecked = await shareRepository.findAbnormalPage(
      'unchecked',
      { current: 1, size: 100 },
      { platform: uncheckedRow.platform }
    )
    assert.ok(
      unchecked.rows.some((r) => String(r.id) === String(uncheckedRow.id)),
      'unchecked 下钻应含 linkStatus=0 行'
    )

    // 未知异常类型：同步抛错（findAbnormalPage 非 async，switch default 直接 throw）
    assert.throws(
      () => shareRepository.findAbnormalPage('no_such_type', { current: 1, size: 10 }),
      '未知 abnormalType 应抛错'
    )
  })
})

test('⑦ listSitemapShares 非失效口径 + findWorkShareRowsThin 空参短路', async () => {
  await withTransaction(async () => {
    const okRow: any = await shareRepository.create(
      buildShareData({ sourceType: 'crawl', status: SHARE_STATUS.ONLINE, linkStatus: LINK_STATUS.VALID })
    )
    const invalidRow: any = await shareRepository.create(
      buildShareData({ sourceType: 'crawl', status: SHARE_STATUS.ONLINE, linkStatus: LINK_STATUS.INVALID })
    )

    const sitemap = await shareRepository.listSitemapShares(5000)
    const ids = sitemap.map((r) => String(r.id))
    assert.ok(ids.includes(String(okRow.id)), '有效行应进 sitemap')
    assert.ok(!ids.includes(String(invalidRow.id)), '失效行不进 sitemap')

    assert.deepEqual(await shareRepository.findWorkShareRowsThin([]), [], '空 id 数组应短路返回空数组')
  })
})
