/**
 * integration：CustomPageRepository（DecorateRepository.ts 内定义，custom_page 表）
 *
 * 覆盖：
 *   ① findByCriteria 全量分页契约；
 *   ② scene 精确过滤；
 *   ③ name like 模糊过滤；
 *   ④ onlyDecorated：仅 decorate 非空行（装修完成口径）；
 *   ⑤ Base CRUD + updatedAt DESC 排序。
 *
 * 可测性缺陷（只记录不改产码）：DecorateRepository.ts 同时导出第二个 SystemPageRepository 类
 * （操作同表 system_page），与独立 src/repository/SystemPageRepository.ts 重复定义——
 * 见交付报告；本文件只测 CustomPageRepository。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildCustomPageData } from '../fixtures'
import { customPageRepository } from '../../../apps/crossPlatformBackend/src/repository/DecorateRepository'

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

test('① findByCriteria 全量分页 + updatedAt DESC', async () => {
  const tag = `t14d_cp_all_${Date.now()}`
  await withTransaction(async () => {
    const first = await customPageRepository.create(buildCustomPageData({ name: `${tag}_1` }))
    // 跨秒创建：BaseModel 时间戳为秒级 DATETIME，同秒并列时 ORDER BY updatedAt DESC 无稳定次序
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const second = await customPageRepository.create(buildCustomPageData({ name: `${tag}_2` }))

    const page = await customPageRepository.findByCriteria({}, 1, 1)
    assert.ok(page.total >= 2, 'total 应不少于本用例 2 行')
    assert.equal(page.records.length, 1)
    // updatedAt DESC：second 创建更晚（跨秒确定）应排第一页
    assert.equal(String(page.records[0].id), String(second.id))

    const page2 = await customPageRepository.findByCriteria({}, 2, 1)
    assert.equal(String(page2.records[0].id), String(first.id))
    assert.ok(!page2.records.map((r: any) => String(r.id)).includes(String(second.id)), '第一页行不重复出现')
  })
})

test('② scene 精确过滤', async () => {
  const scene = `t14d_scene_f_${Date.now()}`
  await withTransaction(async () => {
    const inScene = await customPageRepository.create(buildCustomPageData({ scene }))
    await customPageRepository.create(buildCustomPageData()) // 其它 scene

    const page = await customPageRepository.findByCriteria({ scene }, 1, 10)
    const ids = page.records.map((r: any) => String(r.id))
    assert.ok(ids.includes(String(inScene.id)), '目标 scene 行应命中')
    assert.equal(page.total, 1, 'scene 精确匹配只含本用例行')
  })
})

test('③ name like 模糊过滤', async () => {
  const tag = `t14d_cp_like_${Date.now()}`
  await withTransaction(async () => {
    const hit = await customPageRepository.create(buildCustomPageData({ name: `${tag}_super_page` }))
    await customPageRepository.create(buildCustomPageData({ name: `${tag}_other` }))

    const page = await customPageRepository.findByCriteria({ name: `${tag}_super` }, 1, 10)
    assert.equal(page.total, 1)
    assert.equal(String((page.records[0] as any).id), String(hit.id))
  })
})

test('④ onlyDecorated：仅装修完成行', async () => {
  const scene = `t14d_scene_d_${Date.now()}`
  await withTransaction(async () => {
    const decorated = await customPageRepository.create(
      buildCustomPageData({ scene, decorate: JSON.stringify({ blocks: [{ type: 'banner' }] }) })
    )
    await customPageRepository.create(buildCustomPageData({ scene, decorate: null }))

    const page = await customPageRepository.findByCriteria({ scene, onlyDecorated: true }, 1, 10)
    const ids = page.records.map((r: any) => String(r.id))
    assert.ok(ids.includes(String(decorated.id)), '有装修行应命中')
    assert.equal(page.total, 1, '未装修行应被排除')
  })
})

test('⑤ Base CRUD 全链路', async () => {
  await withTransaction(async () => {
    const created: any = await customPageRepository.create(
      buildCustomPageData({ version: 1, description: '初版' })
    )
    assert.ok(created.id)

    const found = await customPageRepository.findById(created.id)
    assert.equal(found?.description, '初版')

    assert.equal(await customPageRepository.update(created.id, { version: 2, editUser: 't14d-editor' }), 1)
    const after: any = await customPageRepository.findById(created.id)
    assert.equal(after.version, 2)
    assert.equal(after.editUser, 't14d-editor')

    assert.equal(await customPageRepository.deleteById(created.id), 1)
    assert.equal(await customPageRepository.findById(created.id), null)
  })
})
