/**
 * integration：CronConfigRepository（cron_config KV 表，getJson/setJson 往返）
 *
 * 覆盖：
 *   ① setJson 新建 → findByKey → getJson 往返（嵌套对象/数组无损）；
 *   ② getJson 默认值：key 不存在 → 默认；value 非法 JSON → 默认（不抛错）；
 *   ③ setJson 更新语义：值覆盖；description 不传保留原值、传则覆盖；
 *   ④ Base CRUD 路径（create→findById→update→deleteById）。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildCronConfigData } from '../fixtures'
import cronConfigRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/CronConfigRepository'

// 可测性缺陷记录：CronConfigRepository 仅 default 导出类、无实例导出，测试侧自行实例化
const cronConfigRepository = new cronConfigRepositoryRaw()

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

test('① setJson 新建 → findByKey → getJson 往返（嵌套结构无损）', async () => {
  await withTransaction(async () => {
    const payload = { enabled: true, threshold: 42, tags: ['a', 'b'], nested: { deep: { ok: 1 } } }
    const key = `t14d_cfg_roundtrip_${Date.now()}`

    await cronConfigRepository.setJson(key, payload, '往返测试')
    const row = await cronConfigRepository.findByKey(key)
    assert.ok(row, 'setJson 后 findByKey 应命中')
    assert.equal((row as any).configKey, key)
    assert.deepEqual(JSON.parse((row as any).configValue), payload)

    const got = await cronConfigRepository.getJson(key, null)
    assert.deepEqual(got, payload, 'getJson 应还原嵌套结构')
  })
})

test('② getJson 默认值：key 不存在 → 默认；value 非法 JSON → 默认且不抛错', async () => {
  await withTransaction(async () => {
    const fallback = { fallback: true }
    assert.deepEqual(
      await cronConfigRepository.getJson('t14d_cfg_no_such_key', fallback),
      fallback,
      'key 不存在应返回默认值'
    )

    // 直写非法 JSON 字符串再读
    const badKey = `t14d_cfg_badjson_${Date.now()}`
    await cronConfigRepository.create(buildCronConfigData({ configKey: badKey, configValue: 'not-json{' }))
    assert.deepEqual(
      await cronConfigRepository.getJson(badKey, fallback),
      fallback,
      '非法 JSON 应回默认值'
    )

    // value 为 NULL：同样回默认
    const nullKey = `t14d_cfg_nullval_${Date.now()}`
    await cronConfigRepository.create(buildCronConfigData({ configKey: nullKey, configValue: null }))
    assert.deepEqual(await cronConfigRepository.getJson(nullKey, fallback), fallback)
  })
})

test('③ setJson 更新语义：值覆盖 + description 保留/覆盖', async () => {
  await withTransaction(async () => {
    const key = `t14d_cfg_upd_${Date.now()}`

    await cronConfigRepository.setJson(key, { v: 1 }, '初版描述')
    await cronConfigRepository.setJson(key, { v: 2 }) // 不传 description → 保留
    let row: any = await cronConfigRepository.findByKey(key)
    assert.deepEqual(JSON.parse(row.configValue), { v: 2 }, '值应被覆盖')
    assert.equal(row.description, '初版描述', 'description 不传应保留原值')

    await cronConfigRepository.setJson(key, { v: 3 }, '新描述')
    row = await cronConfigRepository.findByKey(key)
    assert.deepEqual(JSON.parse(row.configValue), { v: 3 })
    assert.equal(row.description, '新描述', 'description 传参应覆盖')

    // upsert 语义：同 key 仍只有一行
    assert.equal(await cronConfigRepository.count({ where: { configKey: key } }), 1)
  })
})

test('④ Base CRUD 路径：create→findById→update→deleteById', async () => {
  await withTransaction(async () => {
    const created = await cronConfigRepository.create(buildCronConfigData())
    assert.ok(created.id)

    const found = await cronConfigRepository.findById(created.id)
    assert.equal(found?.configKey, (created as any).configKey)

    assert.equal(await cronConfigRepository.update(created.id, { description: '改描述' }), 1)
    assert.equal((await cronConfigRepository.findById(created.id))?.description, '改描述')

    assert.equal(await cronConfigRepository.deleteById(created.id), 1)
    assert.equal(await cronConfigRepository.findById(created.id), null)
  })
})
