/**
 * integration：RoleRepository（roles 表：条件分页/唯一名查找/默认角色/批量 id 查找）
 *
 * 覆盖：
 *   ① findByCriteria：name like 模糊 + status 精确 + 分页契约；
 *   ② findByName 精确查找（name 唯一索引）；
 *   ③ findDefaultRole：事务内清场（isDefault 全置 false）→ 断言唯一命中本用例行；
 *   ④ findByIds 批量 IN 查找 + Base CRUD。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildRoleData } from '../fixtures'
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

test('① findByCriteria：name like + status 过滤 + 分页', async () => {
  const tag = `t14d_rc_${Date.now()}`
  await withTransaction(async () => {
    await roleRepository.create(buildRoleData({ name: `${tag}_alpha`, status: 1 }))
    await roleRepository.create(buildRoleData({ name: `${tag}_beta`, status: 1 }))
    await roleRepository.create(buildRoleData({ name: `${tag}_gamma`, status: 0 }))

    // name 模糊
    const page = await roleRepository.findByCriteria({ name: `${tag}_al` }, 1, 10)
    assert.equal(page.total, 1)
    assert.equal(page.records[0].name, `${tag}_alpha`)

    // status 精确
    const enabled = await roleRepository.findByCriteria({ status: 1 }, 1, 10)
    const names = enabled.records.map((r) => String(r.name))
    assert.ok(names.includes(`${tag}_alpha`) && names.includes(`${tag}_beta`))
    assert.ok(!names.includes(`${tag}_gamma`), 'status=1 不应含禁用行')

    // 全条件 + 分页
    const all = await roleRepository.findByCriteria({}, 1, 2)
    assert.ok(all.total >= 3)
    assert.equal(all.records.length, 2)
  })
})

test('② findByName 精确查找', async () => {
  await withTransaction(async () => {
    const created = await roleRepository.create(buildRoleData({ name: `t14d_exact_${Date.now()}` }))
    const found = await roleRepository.findByName(created.name)
    assert.equal(String(found?.id), String(created.id))
    assert.equal(await roleRepository.findByName('t14d_no_such_role_name'), null)
  })
})

test('③ findDefaultRole：事务内清场后唯一命中', async () => {
  await withTransaction(async () => {
    // 清场：现有默认行全部置 false（CLS 自动入事务，回滚自动还原）
    await seq.query('UPDATE `roles` SET `isDefault` = 0 WHERE `isDefault` = 1')

    const mine = await roleRepository.create(buildRoleData({ name: `t14d_default_${Date.now()}`, isDefault: true }))
    const def = await roleRepository.findDefaultRole()
    assert.ok(def, '应有默认角色')
    assert.equal(String(def?.id), String(mine.id), '清场后应唯一命中本用例行')
  })
})

test('④ findByIds 批量 IN + Base CRUD', async () => {
  await withTransaction(async () => {
    const ids = []
    for (let i = 0; i < 3; i++) {
      ids.push(String((await roleRepository.create(buildRoleData())).id))
    }

    const two = await roleRepository.findByIds(ids.slice(0, 2))
    assert.equal(two.length, 2)
    const foundIds = two.map((r) => String(r.id)).sort()
    assert.deepEqual(foundIds, [...ids.slice(0, 2)].sort())

    assert.equal((await roleRepository.findByIds(['t14d_missing_id'])).length, 0)

    // CRUD 快路径
    const created = await roleRepository.create(buildRoleData())
    assert.equal(await roleRepository.update(created.id, { dataScope: 5 }), 1)
    assert.equal((await roleRepository.findById(created.id))?.dataScope, 5)
    assert.equal(await roleRepository.deleteById(created.id), 1)
  })
})
