/**
 * integration：ResumeRepository（resume 表：归属四件套 + Phase4 公开接口）
 *
 * 覆盖：
 *   ① findByUserId 归属分页；
 *   ② findByIdAndUserId 归属校验（他人查不到）；
 *   ③ updateByIdAndUserId / deleteByIdAndUserId（更新/删除行数语义）；
 *   ④ findPublicList（isPublic=1 投影 + limit 上限）与 findPublicById（私密行返回 null）。
 *
 * userId 为逻辑归属（无 FK 约束），用 t14d 前缀唯一值即可。
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildResumeData } from '../fixtures'
import { resumeRepository } from '../../../apps/crossPlatformBackend/src/repository/ResumeRepository'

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

test('① findByUserId 归属分页', async () => {
  const userId = `t14d_res_list_${Date.now()}`
  await withTransaction(async () => {
    for (let i = 0; i < 3; i++) {
      await resumeRepository.create(buildResumeData({ userId, title: `简历_${i}` }))
    }
    // 他人行不应混入
    await resumeRepository.create(buildResumeData({ userId: `${userId}_other` }))

    const page = await resumeRepository.findByUserId(userId, 1, 2)
    assert.equal(page.total, 3, '只计本人行')
    assert.equal(page.records.length, 2)
    assert.equal(page.pages, 2)
    assert.ok(page.records.every((r: any) => r.userId === userId), 'records 应全部归属本人')
  })
})

test('② findByIdAndUserId 归属校验：本人可查/他人 null', async () => {
  const owner = `t14d_res_own_${Date.now()}`
  await withTransaction(async () => {
    const created: any = await resumeRepository.create(buildResumeData({ userId: owner, title: '归属校验' }))

    const mine = await resumeRepository.findByIdAndUserId(String(created.id), owner)
    assert.ok(mine)
    assert.equal(mine.title, '归属校验')

    assert.equal(
      await resumeRepository.findByIdAndUserId(String(created.id), `${owner}_hacker`),
      null,
      '他人 id+userId 组合应查不到'
    )
    assert.equal(await resumeRepository.findByIdAndUserId('t14d_no_such_resume', owner), null)
  })
})

test('③ updateByIdAndUserId / deleteByIdAndUserId 行数语义', async () => {
  const owner = `t14d_res_upd_${Date.now()}`
  await withTransaction(async () => {
    const created: any = await resumeRepository.create(buildResumeData({ userId: owner }))

    assert.equal(
      await resumeRepository.updateByIdAndUserId(String(created.id), owner, { title: '改标题', isPublic: 1 }),
      1
    )
    const after: any = await resumeRepository.findById(String(created.id))
    assert.equal(after.title, '改标题')
    assert.equal(after.isPublic, 1)

    // 错误归属 → 0 行受影响
    assert.equal(
      await resumeRepository.updateByIdAndUserId(String(created.id), 'wrong_user', { title: '越权' }),
      0,
      '越权更新应命中 0 行'
    )
    assert.equal((await resumeRepository.findById(String(created.id)) as any).title, '改标题', '越权更新不得生效')

    assert.equal(
      await resumeRepository.deleteByIdAndUserId(String(created.id), 'wrong_user'),
      0,
      '越权删除 0 行'
    )
    assert.equal(await resumeRepository.deleteByIdAndUserId(String(created.id), owner), 1)
    assert.equal(await resumeRepository.findById(String(created.id)), null)
  })
})

test('④ 公开接口：findPublicList 投影+limit / findPublicById 私密 null', async () => {
  const owner = `t14d_res_pub_${Date.now()}`
  await withTransaction(async () => {
    const pub1: any = await resumeRepository.create(
      buildResumeData({ userId: owner, title: '公开1', isPublic: 1, img: '/t14d-img-1.png' })
    )
    const pub2: any = await resumeRepository.create(
      buildResumeData({ userId: owner, title: '公开2', isPublic: 1 })
    )
    const priv: any = await resumeRepository.create(
      buildResumeData({ userId: owner, title: '私密', isPublic: 0 })
    )

    const list = await resumeRepository.findPublicList(5000)
    const ids = list.map((r) => String(r.id))
    assert.ok(ids.includes(String(pub1.id)) && ids.includes(String(pub2.id)), '公开行应在列表中')
    assert.ok(!ids.includes(String(priv.id)), '私密行不应在列表中')
    assert.ok(list.every((r) => typeof r.title === 'string' || r.title === null), '投影字段形状')

    const limited = await resumeRepository.findPublicList(1)
    assert.ok(limited.length <= 1, 'limit 上限应生效')

    const byId = await resumeRepository.findPublicById(String(pub1.id))
    assert.ok(byId, '公开行 findPublicById 应返回对象')
    assert.equal(String((byId as any).id), String(pub1.id))

    assert.equal(await resumeRepository.findPublicById(String(priv.id)), null, '私密行应返回 null')
  })
})
