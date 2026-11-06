/**
 * BaseJob 抽象契约单测（方案 §5 cron 行）
 *
 * 覆盖：validateConfig 全分支（required / number NaN / min-max 边界 / select 合法性 /
 * multiple 跳过选项校验 / 空配置）、preCheck 默认通过、postProcess 兜底、
 * getLiveProgress 无 jobId 纯分支（不触库）。
 *
 * 测试手法：最小测试子类（空执行体，绝不触发任何真实任务）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/base.job.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { BaseJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/base.job'
import type { JobContext, JobResult, ConfigSchema } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

// 网络零外呼守卫（方案 §6）：本文件全程纯内存逻辑，不应有任何外呼
before(() => patchNetworkGuard())
after(async () => {
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 最小测试子类：空执行体（红线：绝不触发真实任务逻辑） */
class TestJob extends BaseJob {
  name = '测试任务'
  type = 'testOnly'
  description = '仅用于 BaseJob 契约验证的最小子类'

  async execute(_config: any, _context: JobContext): Promise<JobResult> {
    return { success: true, message: 'noop' }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'batchSize', label: '批量大小', type: 'number', required: true, min: 1, max: 100 },
        { key: 'engine', label: '引擎', type: 'select', options: [{ value: 'code', label: '规则' }, { value: 'llm', label: '模型' }] },
        { key: 'tags', label: '标签', type: 'select', multiple: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
        { key: 'note', label: '备注', type: 'string', required: false }
      ]
    }
  }
}

const job = new TestJob()
const ctx: JobContext = { logId: 't-log', jobId: 't-job', triggerType: 'scheduled' }

test('① validateConfig：必填缺失 → 报错含字段 label，其余字段不误报', () => {
  const { valid, errors } = job.validateConfig({ engine: 'code' })
  assert.equal(valid, false)
  assert.equal(errors.length, 1)
  assert.match(errors[0], /批量大小 是必填项/)
})

test('② validateConfig：number 字段非数字 → 「必须是数字」', () => {
  const { valid, errors } = job.validateConfig({ batchSize: 'abc' })
  assert.equal(valid, false)
  assert.ok(errors.some(e => /批量大小 必须是数字/.test(e)))
})

test('③ validateConfig：number 边界 → 小于 min / 大于 max 各报一条，区间内通过', () => {
  const below = job.validateConfig({ batchSize: 0, engine: 'code' })
  assert.equal(below.valid, false)
  assert.ok(below.errors.some(e => /批量大小 不能小于 1/.test(e)))

  const above = job.validateConfig({ batchSize: 101, engine: 'code' })
  assert.equal(above.valid, false)
  assert.ok(above.errors.some(e => /批量大小 不能大于 100/.test(e)))

  const ok = job.validateConfig({ batchSize: 100, engine: 'code' })
  assert.deepEqual(ok, { valid: true, errors: [] })
})

test('④ validateConfig：select 单选非法值报错、合法值通过', () => {
  const bad = job.validateConfig({ batchSize: 5, engine: 'unknown' })
  assert.equal(bad.valid, false)
  assert.ok(bad.errors.some(e => /引擎 的值无效/.test(e)))

  const good = job.validateConfig({ batchSize: 5, engine: 'llm' })
  assert.equal(good.valid, true)
})

test('⑤ validateConfig：multiple 多选不校验 options（库实现契约），空串视同未填', () => {
  // multiple: true 时跳过选项校验（base.job.ts:100 !field.multiple 条件）
  const multi = job.validateConfig({ batchSize: 5, tags: ['x', 'y'] })
  assert.equal(multi.valid, true, 'multiple 字段不应参与 options 校验')

  // 空串按「未填」处理，required 字段才报错
  const emptyString = job.validateConfig({ batchSize: '' })
  assert.equal(emptyString.valid, false)
  assert.ok(emptyString.errors.some(e => /批量大小 是必填项/.test(e)))
})

test('⑥ validateConfig：null/undefined 配置视同空对象，可选字段全通过时只报必填', () => {
  const fromNull = job.validateConfig(null)
  const fromUndefined = job.validateConfig(undefined)
  assert.deepEqual(fromNull, fromUndefined)
  assert.equal(fromNull.errors.length, 1, '只有 batchSize 一个必填字段')
})

test('⑦ preCheck 默认通过、postProcess 兜底为空操作', async () => {
  assert.equal(await job.preCheck({ anything: 1 }), true)
  await assert.doesNotReject(() => job.postProcess({ success: true, message: 'x' }))
})

test('⑧ getLiveProgress 无 jobId → 纯分支返回 null（不触库不外呼）', async () => {
  assert.equal(await job.getLiveProgress(), null)
  assert.equal(await job.getLiveProgress(undefined), null)
})

test('⑨ 抽象契约：子类必须实现 name/type/description/execute/getConfigSchema 才可实例化', () => {
  assert.equal(job.name, '测试任务')
  assert.equal(job.type, 'testOnly')
  assert.ok(job.description.length > 0)
  assert.equal(typeof job.execute, 'function')
  assert.ok(Array.isArray(job.getConfigSchema().fields))
})
