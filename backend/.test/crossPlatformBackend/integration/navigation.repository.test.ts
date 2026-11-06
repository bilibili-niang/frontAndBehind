/**
 * integration 层示范用例：NavigationRepository CRUD + 分页（方案 §3，Wave1 交付）
 *
 * 覆盖（全部走真实测试库 admin_project_test，禁止触碰生产库 admin_project）：
 *   ① withTransaction 事务回滚式隔离：repository 方法（签名不透传 transaction，生产代码禁改）
 *      经 mini-CLS 自动入事务 → CRUD 全链路可读可写 → 结束自动 ROLLBACK 零残留；
 *   ② 分页契约：findByCriteria（records/total/current/size/pages）+ deactivateOthersByScene
 *      同场景唯一激活约束 → 回滚无痕；
 *   ③ 对照组：事务外真实落库（t14d_ 前缀，after 钩子 cleanupByPrefix 清理）+
 *      生产库隔离断言（直连 admin_project 只读 SELECT，前缀计数必须为 0）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:int（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=1 ../../.test/crossPlatformBackend/integration/navigation.repository.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import * as mysql from 'mysql2/promise'
import log4js from 'log4js'
import { getSeq, withTransaction, cleanupByPrefix, TEST_DATA_PREFIX } from '../helpers/db'
import { buildNavigationData } from '../fixtures'
import { navigationRepository } from '../../../apps/crossPlatformBackend/src/repository/NavigationRepository'

let seq: Awaited<ReturnType<typeof getSeq>>

before(async () => {
  seq = await getSeq() // ensureTestEnv：守卫 → 建库 → 注入 env → sync → seed admin
})

after(async () => {
  // 事务外对照组数据的清理（§4：t14d_ 前缀 + cleanupByPrefix；禁 DROP/TRUNCATE 全库）
  try {
    await cleanupByPrefix('navigation', 'name', TEST_DATA_PREFIX)
    await cleanupByPrefix('navigation', 'scene', 't14d_scene')
  } finally {
    try {
      await log4js.shutdown()
    } catch {
      // ignore
    }
  }
})

/** 读取 navigation 表中 t14d_ 前缀行数（测试库内自检） */
async function countPrefixedRows(): Promise<number> {
  const [rows] = await seq.query(`SELECT COUNT(*) AS n FROM \`navigation\` WHERE \`name\` LIKE :p`, {
    replacements: { p: `${TEST_DATA_PREFIX}%` }
  })
  return Number((rows as Array<{ n: number | string }>)[0].n)
}

test('① withTransaction 内 CRUD 全链路（create→findById→update）→ 回滚零残留', async () => {
  await withTransaction(async () => {
    const created = await navigationRepository.create(buildNavigationData())
    assert.ok(created.id, 'create 应返回带 UUID 主键的实例')

    const found = await navigationRepository.findById(created.id)
    assert.ok(found, '事务内应能读到刚写入的行')
    assert.equal(found?.name, created.name)

    const affected = await navigationRepository.update(created.id, {
      description: '事务内更新描述'
    })
    assert.equal(affected, 1)

    const afterUpdate = await navigationRepository.findById(created.id)
    assert.equal(afterUpdate?.description, '事务内更新描述')
  })

  // 回滚后：测试库内不应留下任何本用例数据（隔离机制的直接证据）
  assert.equal(await countPrefixedRows(), 0, 'withTransaction 回滚后必须零残留')
})

test('② withTransaction 内分页契约 + 同场景唯一激活 → 回滚无痕', async () => {
  const sharedScene = `t14d_scene_it_${Date.now()}`

  await withTransaction(async () => {
    for (let i = 0; i < 3; i++) {
      // scene 共享、name 唯一：同一场景下 3 条激活导航
      await navigationRepository.create(buildNavigationData({ scene: sharedScene }))
    }

    // 分页契约（BaseRepository.paginate：records/total/current/size/pages）
    const page1 = await navigationRepository.findByCriteria({ scene: sharedScene }, 1, 2)
    assert.equal(page1.total, 3)
    assert.equal(page1.current, 1)
    assert.equal(page1.size, 2)
    assert.equal(page1.pages, 2)
    assert.equal(page1.records.length, 2)

    const page2 = await navigationRepository.findByCriteria({ scene: sharedScene }, 2, 2)
    assert.equal(page2.records.length, 1)

    // 越界页：返回空 records 但契约字段完整
    const page99 = await navigationRepository.findByCriteria({ scene: sharedScene }, 99, 2)
    assert.equal(page99.records.length, 0)
    assert.equal(page99.total, 3)

    // 同场景唯一激活：禁用其他导航后，仅 excludeId 保持激活
    const keeper = page1.records[0]
    await navigationRepository.deactivateOthersByScene(sharedScene, keeper.id)
    const active = await navigationRepository.findActiveByScene(sharedScene)
    assert.ok(active, '禁用其他导航后仍应有一条激活')
    assert.equal(active?.id, keeper.id)
  })

  assert.equal(await countPrefixedRows(), 0, '分页/激活用例回滚后必须零残留')
})

test('③ 对照组：事务外真实落库（前缀清理）+ 生产库隔离断言', async () => {
  const created = await navigationRepository.create(buildNavigationData())
  assert.ok(created.id)
  assert.equal(await countPrefixedRows(), 1, '事务外写入应真实落库（清理交给 after 钩子）')

  // 生产库隔离证据：直连 admin_project 只读 SELECT，t14d_ 前缀计数必须为 0
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD
  })
  try {
    const [rows] = await conn.query(
      "SELECT COUNT(*) AS n FROM `admin_project`.`navigation` WHERE `name` LIKE 't14d_%'"
    )
    const prodCount = Number((rows as Array<{ n: number | string }>)[0].n)
    assert.equal(prodCount, 0, '生产库 admin_project 出现测试前缀数据——隔离被破坏！')
  } finally {
    await conn.end()
  }
})
