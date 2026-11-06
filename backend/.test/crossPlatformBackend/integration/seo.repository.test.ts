/**
 * integration：SeoRepository（seo_push_log 推送日志 + seo_url_list URL 清单聚合仓储）
 *
 * 覆盖：
 *   ① createPushLog → findPushLogList 分页契约 + engine/triggerType 过滤 + 日期窗口（含窗口外为空）；
 *   ② upsertUrl 双重载：两参数（默认 type='static'）与对象入参；findUrlByUrl 精确查找；
 *   ③ upsertUrl 更新分支：isActive 不传保留原值、传则覆盖（url 唯一索引 upsert）；
 *   ④ getActiveUrls/findActive 只含 isActive=1；
 *   ⑤ markPushed 批量回写 lastPushedAt + updateLastPushed 空数组短路。
 *
 * seo_url_list.url 有唯一索引：工厂默认 URL 唯一化；回滚零残留下重复执行安全。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildSeoPushLogData, buildSeoUrlData } from '../fixtures'
import { SeoRepository } from '../../../apps/crossPlatformBackend/src/repository/SeoRepository'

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

test('① createPushLog → findPushLogList 分页 + engine/triggerType/日期窗口过滤', async () => {
  await withTransaction(async () => {
    const uniqEngine = 'bing'
    await SeoRepository.createPushLog({
      triggerType: 'cron',
      engine: uniqEngine,
      urlCount: 3,
      successCount: 2,
      failCount: 1,
      urlList: JSON.stringify(['https://t14d.example.com/a', 'https://t14d.example.com/b', 'https://t14d.example.com/c']),
      errorMsg: null,
      durationMs: 250
    })
    const manualLog = await SeoRepository.createPushLog({
      triggerType: 'manual',
      engine: 'indexnow',
      urlCount: 1,
      successCount: 1,
      failCount: 0,
      urlList: JSON.stringify(['https://t14d.example.com/d']),
      durationMs: 50
    })
    assert.ok(manualLog.id)

    const today = new Date().toISOString().slice(0, 10)
    const page = await SeoRepository.findPushLogList(1, 10, {
      engine: uniqEngine,
      triggerType: 'cron',
      // SeoRepository 日期窗口原样 new Date(ISO)：须传完整时间戳（与 cronlog 内部拼 T23:59:59 不同）
      startDate: `${today}T00:00:00.000Z`,
      endDate: `${today}T23:59:59.999Z`
    })
    assert.ok(page.total >= 1, '本日 bing+cron 推送日志应命中')
    assert.ok(page.records.every((r: any) => r.engine === 'bing' && r.triggerType === 'cron'))
    const hit: any = page.records[0]
    assert.deepEqual(JSON.parse(hit.urlList).length, 3)
    assert.equal(hit.successCount, 2)
    assert.equal(hit.durationMs, 250)

    // 窗口外（2020 年）→ 空 records 且契约字段完整
    const old = await SeoRepository.findPushLogList(1, 10, { startDate: '2020-01-01', endDate: '2020-01-02' })
    assert.equal(old.records.length, 0)
    assert.equal(old.total, 0)
    assert.equal(old.pages, 0)

    // 分页形状
    const p1 = await SeoRepository.findPushLogList(1, 1, {})
    assert.equal(p1.records.length, 1)
    assert.ok(p1.total >= 2, '无过滤 total 应不少于本用例 2 行')
  })
})

test('② upsertUrl 双重载新建 + findUrlByUrl + getActiveUrls', async () => {
  await withTransaction(async () => {
    // 重载 1：两参数
    const url1 = `https://t14d.example.com/ov1/${Date.now()}`
    const created1 = await SeoRepository.upsertUrl(url1, 'system_page')
    assert.ok(created1.id)
    assert.equal(created1.type, 'static', '两参重载默认 static')
    assert.equal(created1.source, 'system_page')
    assert.equal(created1.isActive, 1, '默认启用')

    // 重载 2：对象入参
    const data = buildSeoUrlData({ type: 'dynamic', isActive: 0 })
    const created2 = await SeoRepository.upsertUrl(data)
    assert.equal(created2.type, 'dynamic')
    assert.equal(created2.isActive, 0, '对象 isActive=0 应尊重')

    const found = await SeoRepository.findUrlByUrl(url1)
    assert.equal(String(found?.id), String(created1.id))
    assert.equal(await SeoRepository.findUrlByUrl('https://t14d.example.com/no-such'), null)

    const active = await SeoRepository.getActiveUrls()
    const activeUrls = active.map((r) => String(r.url))
    assert.ok(activeUrls.includes(url1), 'isActive=1 行应在激活清单')
    assert.ok(!activeUrls.includes(data.url), 'isActive=0 行不应在激活清单')
  })
})

test('③ upsertUrl 更新分支：isActive 保留/覆盖', async () => {
  await withTransaction(async () => {
    const url = `https://t14d.example.com/upd/${Date.now()}`
    const created = await SeoRepository.upsertUrl(url, 'hardcoded')

    // 不传 isActive → 保留原值
    const kept = await SeoRepository.upsertUrl({ url, type: 'static', source: 'hardcoded' })
    assert.equal(String(kept.id), String(created.id), '同 URL 应复用同一行（upsert）')
    assert.equal(kept.isActive, 1, 'isActive 不传应保留')
    const [cntRows] = (await seq.query('SELECT COUNT(*) AS n FROM `seo_url_list` WHERE `url` = :url', {
      replacements: { url }
    })) as [Array<{ n: number | string }>, unknown]
    assert.equal(Number(cntRows[0].n), 1, '不产生第二行')

    // 传 isActive=0 → 覆盖
    const off = await SeoRepository.upsertUrl({ url, type: 'static', source: 'hardcoded', isActive: 0 })
    assert.equal(off.isActive, 0)
  })
})

test('④ markPushed 批量回写 lastPushedAt + 空数组短路', async () => {
  await withTransaction(async () => {
    const a = await SeoRepository.upsertUrl(buildSeoUrlData())
    const b = await SeoRepository.upsertUrl(buildSeoUrlData())
    const ids = [Number(a.id), Number(b.id)]

    await SeoRepository.markPushed(ids)
    const rows = await seq.query('SELECT `id`, `lastPushedAt` FROM `seo_url_list` WHERE `id` IN (:a, :b)', {
      replacements: { a: ids[0], b: ids[1] }
    })
    const list = rows[0] as Array<{ id: number | string; lastPushedAt: Date | string | null }>
    assert.equal(list.length, 2)
    assert.ok(list.every((r) => r.lastPushedAt), '两行 lastPushedAt 均应回写')

    // 空数组：updateLastPushed 内部短路不抛错
    await SeoRepository.markPushed([])
    assert.ok(true)
  })
})
