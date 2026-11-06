/**
 * integration：KeywordRepository（pan_crawl_keyword 爬取关键词：findOrCreate/冷却/统计/禁用）
 *
 * 覆盖：
 *   ① normalizeTitle 纯函数（去空格/合并/小写）；
 *   ② findOrCreate 新建（规范化+sha256 hash）与二次复用（created=false 同一行）；
 *   ③ updateLastUsed（lastUsedAt/lastTaskId + usedCount 原子自增）；
 *   ④ updateStats 增量累加 + 空增量 no-op；
 *   ⑤ checkAndDisable 禁用分支（searchCount>=3 且成功率<20%）与保留分支；
 *   ⑥ findRecentUsed 冷却窗口（窗口内 active 命中 / 旧时间戳与 disabled 排除）；
 *   ⑦ findByNormalized。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildKeywordData } from '../fixtures'
import keywordRepositoryRaw, { normalizeTitle } from '../../../apps/crossPlatformBackend/src/repository/KeywordRepository'

// 可测性缺陷记录：KeywordRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const keywordRepository = new keywordRepositoryRaw()

let seq: Awaited<ReturnType<typeof getSeq>>

before(async () => {
  seq = await getSeq()
})

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('① normalizeTitle 纯函数契约', () => {
  assert.equal(normalizeTitle('  Hello   World  '), 'helloworld', '去首尾+合并内部空格+小写')
  assert.equal(normalizeTitle('星际穿越\t\n2024'), '星际穿越2024', '空白字符全合并')
  assert.equal(normalizeTitle('ABC'), 'abc')
})

test('② findOrCreate：新建规范化+hash，二次复用同一行', async () => {
  await withTransaction(async () => {
    const first = await keywordRepository.findOrCreate('  Star  Wars ', 'manual', 'manual_test')
    assert.equal(first.created, true, '首次应新建')
    assert.equal(first.keyword.normalizedKeyword, 'starwars')
    assert.match(first.keyword.keywordHash, /^[0-9a-f]{64}$/, 'keywordHash 应为 sha256 hex')

    // 同一关键词不同原始空格形态 → 复用
    const second = await keywordRepository.findOrCreate('StarWars', 'manual', 'manual_test')
    assert.equal(second.created, false, '同规范化词第二次应复用')
    assert.equal(String(second.keyword.id), String(first.keyword.id))
  })
})

test('③ updateLastUsed：时间戳+任务号落库，usedCount 原子自增', async () => {
  await withTransaction(async () => {
    const kw: any = await keywordRepository.create(buildKeywordData())
    assert.equal(kw.usedCount, 0)

    await keywordRepository.updateLastUsed(kw.id, 'task_abc')
    const after: any = await keywordRepository.findById(kw.id)
    assert.ok(after.lastUsedAt, 'lastUsedAt 应落库')
    assert.equal(after.lastTaskId, 'task_abc')
    assert.equal(after.usedCount, 1)

    await keywordRepository.updateLastUsed(kw.id, 'task_def')
    const twice: any = await keywordRepository.findById(kw.id)
    assert.equal(twice.usedCount, 2, 'usedCount 应累加到 2')
    assert.equal(twice.lastTaskId, 'task_def')
  })
})

test('④ updateStats 增量累加 + 空增量 no-op', async () => {
  await withTransaction(async () => {
    const kw: any = await keywordRepository.create(buildKeywordData())
    await keywordRepository.updateStats(kw.id, { searchCount: 2, successCount: 1, linkCount: 5, importCount: 3 })
    let row: any = await keywordRepository.findById(kw.id)
    assert.deepEqual(
      { s: row.searchCount, ok: row.successCount, l: row.linkCount, i: row.importCount },
      { s: 2, ok: 1, l: 5, i: 3 }
    )

    await keywordRepository.updateStats(kw.id, { searchCount: 1 })
    row = await keywordRepository.findById(kw.id)
    assert.equal(row.searchCount, 3)
    assert.equal(row.successCount, 1, '未传字段保持')

    // 空增量：不抛错不改值
    await keywordRepository.updateStats(kw.id, {})
    row = await keywordRepository.findById(kw.id)
    assert.equal(row.searchCount, 3)
  })
})

test('⑤ checkAndDisable：低成功率禁用 / 搜索不足不禁 / 高成功率不禁', async () => {
  await withTransaction(async () => {
    // 分支 1：searchCount=5, successCount=0（0% < 20%）→ disabled
    const bad: any = await keywordRepository.create(buildKeywordData({ searchCount: 5, successCount: 0 }))
    await keywordRepository.checkAndDisable(bad.id)
    const badAfter: any = await keywordRepository.findById(bad.id)
    assert.equal(badAfter.status, 'disabled')
    assert.ok(String(badAfter.disabledReason).includes('成功率过低'))
    assert.ok(badAfter.disabledAt, '禁用时间应落库')

    // 分支 2：searchCount=2（<3）→ 不禁
    const few: any = await keywordRepository.create(buildKeywordData({ searchCount: 2, successCount: 0 }))
    await keywordRepository.checkAndDisable(few.id)
    assert.equal((await keywordRepository.findById(few.id) as any).status, 'active')

    // 分支 3：成功率 30%（>=20%）→ 不禁
    const good: any = await keywordRepository.create(buildKeywordData({ searchCount: 10, successCount: 3 }))
    await keywordRepository.checkAndDisable(good.id)
    assert.equal((await keywordRepository.findById(good.id) as any).status, 'active')

    // 不存在 id：静默返回不抛错
    await keywordRepository.checkAndDisable('t14d_missing_kw')
    assert.ok(true)
  })
})

test('⑥ findRecentUsed 冷却窗口：active+窗口内命中，旧时间/停用排除', async () => {
  await withTransaction(async () => {
    const kwFresh: any = await keywordRepository.create(buildKeywordData())
    await keywordRepository.updateLastUsed(kwFresh.id, 'task_fresh')

    const kwOld: any = await keywordRepository.create(
      buildKeywordData({ lastUsedAt: new Date(Date.now() - 365 * 86400_000) })
    )
    const kwDisabled: any = await keywordRepository.create(
      buildKeywordData({ status: 'disabled', lastUsedAt: new Date() })
    )

    const set7 = await keywordRepository.findRecentUsed(7)
    assert.ok(set7.has(kwFresh.normalizedKeyword), '窗口内 active 行应命中')
    assert.ok(!set7.has(kwOld.normalizedKeyword), '一年前的旧时间戳应被 7 天窗排除')
    assert.ok(!set7.has(kwDisabled.normalizedKeyword), 'disabled 行应被排除')

    const setWide = await keywordRepository.findRecentUsed(400)
    assert.ok(setWide.has(kwOld.normalizedKeyword), '400 天宽窗应包含旧行（仍 active）')
  })
})

test('⑦ findByNormalized + Base CRUD', async () => {
  await withTransaction(async () => {
    const kw: any = await keywordRepository.create(buildKeywordData())
    const found = await keywordRepository.findByNormalized(kw.normalizedKeyword)
    assert.equal(String(found?.id), String(kw.id))
    assert.equal(await keywordRepository.findByNormalized('t14d_no_such_normalized'), null)

    assert.equal(await keywordRepository.update(kw.id, { priority: 9 }), 1)
    assert.equal((await keywordRepository.findById(kw.id) as any).priority, 9)
    assert.equal(await keywordRepository.deleteById(kw.id), 1)
    assert.equal(await keywordRepository.findById(kw.id), null)
  })
})
