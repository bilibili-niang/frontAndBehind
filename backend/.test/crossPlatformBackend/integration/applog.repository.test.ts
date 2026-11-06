/**
 * integration：AppLogRepository（app_log 全级别日志表：bulkWrite/表大小/清理/压缩）
 *
 * 覆盖：
 *   ① bulkWrite 批量写入 + 前缀查询（category 唯一化便于精确断言）；
 *   ② getSizeMB：返回非负数值（information_schema 实时统计口径）；
 *   ③ cleanToSize 巨大目标值：不触发删除返回 0（安全验证清理短路分支）；
 *   ④ CRUD 路径 + compactTable（事务外 OPTIMIZE，隐式提交语义 → 放对照组）。
 *
 * 红线：cleanToSize 的删除分支会删最旧行（全表口径），测试只走「已达标不删」短路分支，
 * 不对测试库 app_log 触发真实删除。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { buildAppLogData } from '../fixtures'
import appLogRepositoryRaw from '../../../apps/crossPlatformBackend/src/repository/AppLogRepository'

// 可测性缺陷记录：AppLogRepository 仅 default 导出类、无实例导出（导出形态不统一），测试侧自行实例化
const appLogRepository = new appLogRepositoryRaw()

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

test('① bulkWrite 批量写入 + findAll/where 查询', async () => {
  // category 列 STRING(20)：t14d(4)+8位日期36进制=12 字符，上限内
  const cat = `t14d${Date.now().toString(36)}`
  await withTransaction(async () => {
    await appLogRepository.bulkWrite([
      { level: 'info', category: cat, message: '批量日志 1', context: { seq: 1 } },
      { level: 'warn', category: cat, message: '批量日志 2', context: { seq: 2 } },
      { level: 'error', category: cat, message: '批量日志 3', context: null }
    ])

    assert.equal(await appLogRepository.count({ where: { category: cat } }), 3)
    const rows = await appLogRepository.findAll({ where: { category: cat } })
    assert.equal(rows.length, 3)
    assert.deepEqual(
      rows.map((r: any) => r.level).sort(),
      ['error', 'info', 'warn'],
      'bulkCreate 三行 level 应齐全'
    )
    // 同秒 createdAt 并列无稳定次序：按 message 定位行断言 JSON 无损
    const row1: any = rows.find((r) => r.message === '批量日志 1')
    assert.ok(row1, 'message 定位行应存在')
    assert.deepEqual(row1.context, { seq: 1 }, 'JSON context 应无损往返')
    const row3: any = rows.find((r) => r.message === '批量日志 3')
    assert.ok(row3.context == null, 'context null 应保持')
  })
})

test('② getSizeMB：非负数值（事务外直调）', async () => {
  const size = await appLogRepository.getSizeMB()
  assert.equal(typeof size, 'number')
  assert.ok(size >= 0, '表大小应为非负 MB 数值')
})

test('③ cleanToSize 目标已达标：短路返回 0 且零删除', async () => {
  await withTransaction(async () => {
    // 目标 10^6 MB：任何测试库表都远小于该阈值 → 只走 size<=target 短路分支
    const deleted = await appLogRepository.cleanToSize(1_000_000, 100)
    assert.equal(deleted, 0, '已达标时不应删除任何行')
  })
})

test('④ CRUD 路径：create→findById→update→deleteById', async () => {
  await withTransaction(async () => {
    const created: any = await appLogRepository.create(buildAppLogData({ level: 'fatal', message: '致命日志' }))
    assert.ok(created.id)

    const found = await appLogRepository.findById(created.id)
    assert.equal(found?.level, 'fatal')
    assert.equal(found?.message, '致命日志')

    assert.equal(await appLogRepository.update(created.id, { message: '改后' }), 1)
    assert.equal((await appLogRepository.findById(created.id))?.message, '改后')

    assert.equal(await appLogRepository.deleteById(created.id), 1)
    assert.equal(await appLogRepository.findById(created.id), null)
  })
})

test('⑤ 对照组：compactTable 物理回收（事务外执行，隐式提交语义）', async () => {
  await appLogRepository.compactTable()
  // OPTIMIZE 无返回值断言意义；能正常结束即通过（远程小表秒级在线 DDL）
  assert.ok(true)
})
