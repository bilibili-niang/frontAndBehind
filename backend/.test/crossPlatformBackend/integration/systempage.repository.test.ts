/**
 * integration：SystemPageRepository（src/repository/SystemPageRepository.ts，system_page 表）
 *
 * 覆盖：
 *   ① findByCriteria：name like / scene 精确 / 组合 + 分页；
 *   ② isProtected：1→true / 0→false / 不存在→false；
 *   ③ Base CRUD（含 isDeleted/isProtected 默认值契约）。
 *
 * 注意：DecorateRepository.ts 内另有同名 SystemPageRepository 类（重复定义，见交付报告），
 * 本文件测的是独立 src/repository/SystemPageRepository.ts 导出的单例。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildSystemPageData } from '../fixtures'
import { systemPageRepository } from '../../../apps/crossPlatformBackend/src/repository/SystemPageRepository'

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

test('① findByCriteria：name like / scene / 组合过滤', async () => {
  const tag = `t14d_sp_c_${Date.now()}`
  const scene = `t14d_scene_sp_${Date.now()}`
  await withTransaction(async () => {
    const a = await systemPageRepository.create(
      buildSystemPageData({ name: `${tag}_services`, scene })
    )
    await systemPageRepository.create(buildSystemPageData({ name: `${tag}_about`, scene }))

    const byName = await systemPageRepository.findByCriteria({ name: `${tag}_services` }, 1, 10)
    assert.equal(byName.total, 1)
    assert.equal(String((byName.records[0] as any).id), String(a.id))

    const byScene = await systemPageRepository.findByCriteria({ scene }, 1, 10)
    assert.equal(byScene.total, 2)

    const combo = await systemPageRepository.findByCriteria({ name: `${tag}_about`, scene }, 1, 10)
    assert.equal(combo.total, 1)

    const page = await systemPageRepository.findByCriteria({}, 1, 1)
    assert.equal(page.records.length, 1)
    assert.ok(page.total >= 2)
  })
})

test('② isProtected 三分支：1/0/不存在', async () => {
  await withTransaction(async () => {
    const locked = await systemPageRepository.create(buildSystemPageData({ isProtected: 1 }))
    const unlocked = await systemPageRepository.create(buildSystemPageData({ isProtected: 0 }))

    assert.equal(await systemPageRepository.isProtected(String(locked.id)), true)
    assert.equal(await systemPageRepository.isProtected(String(unlocked.id)), false)
    assert.equal(await systemPageRepository.isProtected('t14d_no_such_page'), false, '不存在行返回 false')
  })
})

test('③ Base CRUD + 默认值契约（isDeleted=0 / isProtected=0）', async () => {
  await withTransaction(async () => {
    const created: any = await systemPageRepository.create(buildSystemPageData())
    assert.ok(created.id)
    assert.equal(created.isDeleted, 0, 'isDeleted 默认 0')
    assert.equal(created.isProtected, 0, 'isProtected 默认 0')

    const found = await systemPageRepository.findById(created.id)
    assert.equal(found?.key, (created as any).key)

    assert.equal(await systemPageRepository.update(created.id, { version: 'v2', updateUser: 't14d-upd' }), 1)
    const after: any = await systemPageRepository.findById(created.id)
    assert.equal(after.version, 'v2')
    assert.equal(after.updateUser, 't14d-upd')

    assert.equal(await systemPageRepository.deleteById(created.id), 1)
    assert.equal(await systemPageRepository.findById(created.id), null)
  })
})
