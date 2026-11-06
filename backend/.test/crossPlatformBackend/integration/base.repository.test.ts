/**
 * integration：BaseRepository 通用契约（count/findAll/paginate + CRUD + 边界）
 *
 * 载体：RoleRepository（roles 表，name 唯一索引 → 精确断言不互踩；paranoid 软删可测穿透）。
 * 覆盖（方案 §5 repo 行「BaseRepository 契约」）：
 *   ① count / findAll 组合契约（前缀过滤精确断言）；
 *   ② paginate 分页契约（records/total/current/size/pages）+ 偏移越界 + 空匹配；
 *   ③ 边界：current=0（负 OFFSET，契约缺陷：不防御直接抛 SQL 错）、size 越大值（单页全量）；
 *   ④ CRUD：create→findById→update→deleteById + 软删穿透（paranoid:false）+ 幂等删除返回 0；
 *   ⑤ 对照组：事务外真实落库（t14d_ 前缀，after 清理）+ 生产库隔离断言。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:int（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=1 ../../.test/crossPlatformBackend/integration/base.repository.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import * as mysql from 'mysql2/promise'
import log4js from 'log4js'
import { getSeq, withTransaction, cleanupByPrefix, TEST_DATA_PREFIX } from '../helpers/db'
import { buildRoleData } from '../fixtures'
import { roleRepository } from '../../../apps/crossPlatformBackend/src/repository/RoleRepository'

let seq: Awaited<ReturnType<typeof getSeq>>

before(async () => {
  seq = await getSeq()
})

after(async () => {
  try {
    await cleanupByPrefix('roles', 'name', TEST_DATA_PREFIX)
  } finally {
    try {
      await log4js.shutdown()
    } catch {
      // ignore
    }
  }
})

/** roles 表内 name 带 t14d_base 组前缀的行数（组内自检用独立前缀，避免与其它用例互踩） */
async function countGroupRows(tag: string): Promise<number> {
  const [rows] = await seq.query(
    'SELECT COUNT(*) AS n FROM `roles` WHERE `name` LIKE :p',
    { replacements: { p: `t14d_base_${tag}%` } }
  )
  return Number((rows as Array<{ n: number | string }>)[0].n)
}

/** 事务内造 3 行同组数据，返回创建的行 */
async function seedThree(t: string) {
  const rows = []
  for (let i = 0; i < 3; i++) {
    rows.push(await roleRepository.create(buildRoleData({ name: `t14d_base_${t}_${i}` })))
  }
  return rows
}

const groupWhere = (tag: string) => ({ name: { [Op.like]: `t14d_base_${tag}%` } })

test('① count/findAll 契约：前缀过滤精确计数 + 无条件查询可用', async () => {
  const tag = `c1_${Date.now()}`
  await withTransaction(async () => {
    await seedThree(tag)

    assert.equal(await countGroupRows(tag), 3, '事务内落库 3 行应可精确计数')
    assert.equal(await roleRepository.count({ where: groupWhere(tag) }), 3, 'count(where) 应等于 3')

    const all = await roleRepository.findAll({ where: groupWhere(tag) })
    assert.equal(all.length, 3, 'findAll(where) 应返回 3 行')
    assert.ok(all.every((r) => (r as any).name.startsWith(`t14d_base_${tag}`)), 'findAll 结果应全部命中前缀')

    // 无条件查询（表含 seed/其它数据也应可用且不少于本组行数）
    assert.ok((await roleRepository.findAll()) instanceof Array, 'findAll() 无条件应返回数组')
    assert.ok((await roleRepository.count()) >= 3, 'count() 无条件应不少于本组 3 行')
  })
  assert.equal(await countGroupRows(tag), 0, '回滚后零残留')
})

test('② paginate 契约：records/total/current/size/pages + 越界页返回空 records', async () => {
  const tag = `c2_${Date.now()}`
  await withTransaction(async () => {
    await seedThree(tag)

    const page1 = await roleRepository.paginate({ current: 1, size: 2 }, { where: groupWhere(tag) })
    assert.equal(page1.total, 3)
    assert.equal(page1.current, 1)
    assert.equal(page1.size, 2)
    assert.equal(page1.pages, 2)
    assert.equal(page1.records.length, 2)

    const page2 = await roleRepository.paginate({ current: 2, size: 2 }, { where: groupWhere(tag) })
    assert.equal(page2.records.length, 1)
    assert.equal(page2.total, 3)

    // 偏移越界：返回空 records 但契约字段完整（total/pages 不受影响）
    const page99 = await roleRepository.paginate({ current: 99, size: 2 }, { where: groupWhere(tag) })
    assert.equal(page99.records.length, 0)
    assert.equal(page99.total, 3)
    assert.equal(page99.pages, 2)
    assert.equal(page99.current, 99)

    // 空匹配条件：空表语义（records/total/pages 全 0）
    const empty = await roleRepository.paginate(
      { current: 1, size: 10 },
      { where: { name: { [Op.like]: `t14d_base_${tag}_none%` } } }
    )
    assert.equal(empty.records.length, 0)
    assert.equal(empty.total, 0)
    assert.equal(empty.pages, 0)
  })
  assert.equal(await countGroupRows(tag), 0)
})

test('③ 边界：current=0 产生负 OFFSET 直接抛 SQL 错（契约缺陷实证）+ size 越大值单页全量', async () => {
  const tag = `c3_${Date.now()}`
  await withTransaction(async () => {
    await seedThree(tag)

    // current=0 → offset=(0-1)*size=-2 → MySQL 语法错误。BaseRepository 未防御 current<1，
    // 记录为可测性/健壮性缺陷（见交付报告），此处断言真实行为为 rejects
    await assert.rejects(
      () => roleRepository.paginate({ current: 0, size: 2 }, { where: groupWhere(tag) }),
      'current=0 负 OFFSET 应抛错而非静默返回错误页'
    )

    // size 远大于行数：单页全量返回，pages=1
    const bigPage = await roleRepository.paginate({ current: 1, size: 10000 }, { where: groupWhere(tag) })
    assert.equal(bigPage.records.length, 3)
    assert.equal(bigPage.total, 3)
    assert.equal(bigPage.pages, 1)
  })
  assert.equal(await countGroupRows(tag), 0)
})

test('④ CRUD 全链路：create→findById→update→deleteById + 软删穿透 + 幂等删除', async () => {
  const tag = `c4_${Date.now()}`
  await withTransaction(async () => {
    const created = await roleRepository.create(buildRoleData({ name: `t14d_base_${tag}_one` }))
    assert.ok(created.id, 'create 应返回带 UUID 主键的实例')

    const found = await roleRepository.findById(created.id)
    assert.ok(found)
    assert.equal(found?.name, `t14d_base_${tag}_one`)

    assert.equal(await roleRepository.update(created.id, { description: '更新后的描述' }), 1)
    assert.equal((await roleRepository.findById(created.id))?.description, '更新后的描述')

    // update 不存在 id：affected=0
    assert.equal(await roleRepository.update(`nonexistent_${tag}`, { description: 'x' }), 0)

    // deleteById：软删后默认 findById 不可见，paranoid:false 穿透可见
    assert.equal(await roleRepository.deleteById(created.id), 1)
    assert.equal(await roleRepository.findById(created.id), null, '软删后 findById 应为 null')
    const ghost = await roleRepository.findById(created.id, { paranoid: false })
    assert.ok(ghost, 'paranoid:false 应穿透软删看到行')
    assert.ok((ghost as any).deletedAt, '穿透行应带 deletedAt')

    // 重复删除同一 id：0（幂等）
    assert.equal(await roleRepository.deleteById(created.id), 0)
  })
  assert.equal(await countGroupRows(tag), 0)
})

test('⑤ 对照组：事务外真实落库（前缀清理）+ 生产库隔离断言', async () => {
  const created = await roleRepository.create(buildRoleData({ name: `t14d_base_out_of_tx` }))
  assert.ok(created.id)
  assert.equal(await countGroupRows('out_of_tx'), 1, '事务外写入应真实落库')

  // 生产库隔离证据：直连 admin_project 只读 SELECT，t14d_ 前缀计数必须为 0
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD
  })
  try {
    const [rows] = await conn.query(
      "SELECT COUNT(*) AS n FROM `admin_project`.`roles` WHERE `name` LIKE 't14d_%'"
    )
    const prodCount = Number((rows as Array<{ n: number | string }>)[0].n)
    assert.equal(prodCount, 0, '生产库 admin_project 出现测试前缀数据——隔离被破坏！')
  } finally {
    await conn.end()
  }
})
