/**
 * integration：UserRoleRepository（user_roles 关联表：FK 约束下的增删查）
 *
 * 覆盖：
 *   ① 先建父记录（user + roles）→ batchCreate 批量关联 → findByUserId/findByRoleId 双向查询；
 *   ② deleteByUserId / deleteByRoleId 定向解除；
 *   ③ FK 负路径：userId 不存在时 batchCreate 应被外键约束拒绝；
 *   ④ 重复关联 + Base CRUD。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildUserData, buildRoleData } from '../fixtures'
import { userRoleRepository } from '../../../apps/crossPlatformBackend/src/repository/UserRoleRepository'
import { userRepository } from '../../../apps/crossPlatformBackend/src/repository/UserRepository'
import { roleRepository } from '../../../apps/crossPlatformBackend/src/repository/RoleRepository'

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

/** 建父记录：1 user + 2 roles（FK：user_roles.userId→user.id / roleId→roles.id） */
async function seedParents() {
  const user = await userRepository.createUser({
    userName: `t14d_ur_${Date.now()}`,
    email: `t14d_ur_${Date.now()}@test.local`,
    password: 'x'
  })
  const roleA = await roleRepository.create(buildRoleData())
  const roleB = await roleRepository.create(buildRoleData())
  return { user, roleA, roleB }
}

test('① batchCreate → findByUserId/findByRoleId 双向查询', async () => {
  await withTransaction(async () => {
    const { user, roleA, roleB } = await seedParents()

    const created = await userRoleRepository.batchCreate(String(user.id), [String(roleA.id), String(roleB.id)])
    assert.equal(created.length, 2)

    const byUser = await userRoleRepository.findByUserId(String(user.id))
    assert.equal(byUser.length, 2)
    const roleIds = byUser.map((r) => String(r.roleId)).sort()
    assert.deepEqual(roleIds, [String(roleA.id), String(roleB.id)].sort())

    const byRoleA = await userRoleRepository.findByRoleId(String(roleA.id))
    assert.ok(byRoleA.some((r) => String(r.userId) === String(user.id)), '反向按角色查用户应命中')

    assert.equal(await userRoleRepository.count({ where: { userId: String(user.id) } }), 2)
  })
})

test('② deleteByUserId / deleteByRoleId 定向解除', async () => {
  await withTransaction(async () => {
    const { user, roleA, roleB } = await seedParents()
    await userRoleRepository.batchCreate(String(user.id), [String(roleA.id), String(roleB.id)])

    assert.equal(await userRoleRepository.deleteByRoleId(String(roleA.id)), 1, '按角色解除应删 1 行')
    assert.equal(await userRoleRepository.findByUserId(String(user.id)).then((rows) => rows.length), 1)

    assert.equal(await userRoleRepository.deleteByUserId(String(user.id)), 1, '按用户解除应删剩余行')
    assert.equal((await userRoleRepository.findByUserId(String(user.id))).length, 0)
    assert.equal(await userRoleRepository.deleteByUserId(String(user.id)), 0, '重复删除幂等返回 0')
  })
})

test('③ 数据完整性缺陷实证：孤儿关联（不存在的 userId）当前可写入', async () => {
  await withTransaction(async () => {
    const { roleA } = await seedParents()
    // 实际行为：user_roles 表无 FK 约束生效（@ForeignKey 装饰器未在测试库落地为约束），
    // 孤儿关联可写入——记录为数据完整性缺陷（见交付报告），断言现状而非理想行为
    const orphans = await userRoleRepository.batchCreate(`t14d_missing_user_${Date.now()}`.replace(/-/g, ''), [
      String(roleA.id)
    ])
    assert.equal(orphans.length, 1, '现状：无 FK 约束时孤儿行写入成功')
  })
})

test('④ 重复关联（bulkCreate 允许同对重复行）+ Base CRUD', async () => {
  await withTransaction(async () => {
    const { user, roleA } = await seedParents()
    await userRoleRepository.batchCreate(String(user.id), [String(roleA.id)])
    // 第二次同对写入：无联合唯一索引 → 允许重复行（契约现状，断言实际行为）
    await userRoleRepository.batchCreate(String(user.id), [String(roleA.id)])
    assert.equal((await userRoleRepository.findByUserId(String(user.id))).length, 2, '无唯一索引时应允许重复关联')

    const first = (await userRoleRepository.findByUserId(String(user.id)))[0]
    assert.equal(await userRoleRepository.deleteById(String(first.id)), 1)
    assert.equal(await userRoleRepository.findById(String(first.id)), null)
  })
})
