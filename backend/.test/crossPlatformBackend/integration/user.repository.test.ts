/**
 * integration：UserRepository（user 表：凭据查找/列表脱敏/更新/软删）
 *
 * 覆盖：
 *   ① createUser → findByCredentials（userName+password / phoneNumber 分支 / 空条件）；
 *   ② findUserList 分页契约 + 密码脱敏（exclude password）；
 *   ③ updateUser 存在/不存在语义；findByUserName / findByEmail；
 *   ④ paranoid 软删：deleteById → findById null → paranoid:false 穿透。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildUserData } from '../fixtures'
import { userRepository } from '../../../apps/crossPlatformBackend/src/repository/UserRepository'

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

test('① createUser → findByCredentials 三分支', async () => {
  await withTransaction(async () => {
    const created = await userRepository.createUser({
      userName: `t14d_cred_${Date.now()}`,
      email: `t14d_cred_${Date.now()}@test.local`,
      password: 'pwd123',
      // phoneNumber 有 is 校验（^1[3-9]\d{9}$）：合法 13x 号段
      phoneNumber: `138${String(Date.now()).slice(-8)}`
    })
    assert.ok(created.id)

    // userName+password 命中
    const byName = await userRepository.findByCredentials({
      userName: created.userName,
      password: 'pwd123'
    })
    assert.ok(byName, '正确凭据应命中')
    assert.equal(String(byName?.id), String(created.id))

    // 密码错误 → null
    assert.equal(
      await userRepository.findByCredentials({ userName: created.userName, password: 'wrong' }),
      null
    )

    // phoneNumber 分支（无 userName）
    const byPhone = await userRepository.findByCredentials({ phoneNumber: created.phoneNumber })
    assert.ok(byPhone, '手机号分支应命中')

    // 空条件 → findOne({where:{}})（库内有 seed admin，返回任意行）
    assert.ok(await userRepository.findByCredentials({}), '空条件应返回任意一行而非抛错')
  })
})

test('② findUserList 分页 + 密码脱敏', async () => {
  await withTransaction(async () => {
    const suffix = Date.now()
    for (let i = 0; i < 3; i++) {
      await userRepository.createUser({
        userName: `t14d_list_${suffix}_${i}`,
        email: `t14d_list_${suffix}_${i}@test.local`,
        password: 'x'.repeat(60)
      })
    }

    const page = await userRepository.findUserList(1, 2)
    assert.ok(page.total >= 3, 'total 应不少于本用例 3 行')
    assert.equal(page.records.length, 2)
    assert.ok(page.records.every((r: any) => r.password === undefined), '列表行不得泄漏 password 字段')
    assert.ok(page.pages >= 2)
  })
})

test('③ updateUser 存在/不存在 + findByUserName/findByEmail', async () => {
  await withTransaction(async () => {
    const suffix = Date.now()
    const created = await userRepository.createUser({
      userName: `t14d_upd_${suffix}`,
      email: `t14d_upd_${suffix}@test.local`,
      password: 'p'
    })

    const updated = await userRepository.updateUser(String(created.id), {
      avatar: '/t14d-avatar.png',
      gender: '1',
      status: 1
    })
    assert.ok(updated, '更新存在行应返回实例')
    assert.equal(updated?.avatar, '/t14d-avatar.png')

    assert.equal(await userRepository.updateUser('t14d_no_such_user', { status: 0 }), null, '更新不存在行返回 null')

    assert.equal(String((await userRepository.findByUserName(created.userName))?.id), String(created.id))
    assert.equal(String((await userRepository.findByEmail(created.email))?.id), String(created.id))
    assert.equal(await userRepository.findByUserName(`t14d_missing_${suffix}`), null)
  })
})

test('④ paranoid 软删链路：删除→不可见→穿透可见', async () => {
  await withTransaction(async () => {
    const suffix = Date.now()
    const created = await userRepository.createUser({
      userName: `t14d_del_${suffix}`,
      email: `t14d_del_${suffix}@test.local`,
      password: 'p'
    })

    assert.equal(await userRepository.deleteById(String(created.id)), 1)
    assert.equal(await userRepository.findById(String(created.id)), null, '软删后默认不可见')

    const ghost = await userRepository.findById(String(created.id), { paranoid: false })
    assert.ok(ghost, 'paranoid:false 应穿透')
    assert.ok((ghost as any).deletedAt, '穿透行应带 deletedAt')
  })
})
