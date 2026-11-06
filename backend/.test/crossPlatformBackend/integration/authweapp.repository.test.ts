/**
 * integration：AuthWeappRepository（auth_weapp 微信授权：openId 查找/会话更新/手机号绑定）
 *
 * 覆盖：
 *   ① create → findByOpenId（业务唯一键查找）；
 *   ② updateSession：sessionKey/unionId 更新；openId 不存在时静默 no-op 不抛错；
 *   ③ bindPhoneAndUser：手机号与 userId 绑定（userId 无 FK，快照语义）；
 *   ④ Base CRUD + paranoid 软删。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildAuthWeappData } from '../fixtures'
import { authWeappRepository } from '../../../apps/crossPlatformBackend/src/repository/AuthWeappRepository'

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

test('① create → findByOpenId 命中/未命中', async () => {
  await withTransaction(async () => {
    const openId = `t14d_open_find_${Date.now()}`
    const created: any = await authWeappRepository.create(buildAuthWeappData({ openId, sessionKey: 'sk_1' }))
    assert.ok(created.id)

    const found = await authWeappRepository.findByOpenId(openId)
    assert.ok(found, 'openId 应命中')
    assert.equal(String(found?.id), String(created.id))
    assert.equal(found?.sessionKey, 'sk_1')

    assert.equal(await authWeappRepository.findByOpenId('t14d_no_such_openid'), null)
  })
})

test('② updateSession：更新 sessionKey/unionId；未知 openId 静默 no-op', async () => {
  await withTransaction(async () => {
    const openId = `t14d_open_sess_${Date.now()}`
    await authWeappRepository.create(buildAuthWeappData({ openId, sessionKey: 'old' }))

    await authWeappRepository.updateSession(openId, 'new_session_key', 'union_abc')
    const row: any = await authWeappRepository.findByOpenId(openId)
    assert.equal(row.sessionKey, 'new_session_key')
    assert.equal(row.unionId, 'union_abc')

    // 不存在的 openId：静默返回不抛错（无 upsert 语义——记录为行为契约）
    await authWeappRepository.updateSession('t14d_no_such_openid_x', 'sk', 'uid')
    assert.equal(await authWeappRepository.count({ where: { openId: 't14d_no_such_openid_x' } }), 0)
  })
})

test('③ bindPhoneAndUser：手机号与用户绑定 + 越权覆盖路径', async () => {
  await withTransaction(async () => {
    const openId = `t14d_open_bind_${Date.now()}`
    await authWeappRepository.create(buildAuthWeappData({ openId }))

    await authWeappRepository.bindPhoneAndUser(openId, '13800001111', 'user_snapshot_001')
    const row: any = await authWeappRepository.findByOpenId(openId)
    assert.equal(row.phoneNumber, '13800001111')
    assert.equal(row.userId, 'user_snapshot_001')

    // 再绑一次（换号）→ 覆盖
    await authWeappRepository.bindPhoneAndUser(openId, '13900002222', 'user_snapshot_002')
    const rebound: any = await authWeappRepository.findByOpenId(openId)
    assert.equal(rebound.phoneNumber, '13900002222')
    assert.equal(rebound.userId, 'user_snapshot_002')

    // 未知 openId：静默 no-op
    await authWeappRepository.bindPhoneAndUser('t14d_no_such_openid_y', '137', 'u')
    assert.ok(true)
  })
})

test('④ Base CRUD + paranoid 软删', async () => {
  await withTransaction(async () => {
    const created: any = await authWeappRepository.create(buildAuthWeappData())
    assert.ok(created.id)

    assert.equal(await authWeappRepository.update(created.id, { phoneNumber: '13611112222' }), 1)
    assert.equal((await authWeappRepository.findById(created.id))?.phoneNumber, '13611112222')

    assert.equal(await authWeappRepository.deleteById(created.id), 1)
    assert.equal(await authWeappRepository.findById(created.id), null)

    const ghost = await authWeappRepository.findById(created.id, { paranoid: false })
    assert.ok(ghost, 'paranoid:false 穿透软删')
    assert.ok((ghost as any).deletedAt)
  })
})
