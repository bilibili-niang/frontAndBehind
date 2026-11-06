import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import { enqueueImageOptimize } from '@/service/QueueService'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：无 REDIS_URL 时队列模块 disabled，全程不应触网
before(() => patchNetworkGuard())
after(() => restoreNetworkGuard())

/**
 * 队列基建单测（商业化技术升级步骤 9 自测）
 * 运行环境无 REDIS_URL（.env.development 未配置）→ 整模块 disabled
 * 契约：enqueueImageOptimize 返回 false（调用方应同步回退执行 optimizeImageFile）
 */

// 收尾关闭 log4js 文件流，避免测试进程挂起
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

test('无 REDIS_URL 时 enqueueImageOptimize 走 disabled 分支返回 false', async () => {
  // 环境前置断言：本测试必须运行在无 REDIS_URL 的内存/降级模式
  assert.equal(process.env.REDIS_URL || '', '', '本用例要求测试环境不配置 REDIS_URL')

  const result = await enqueueImageOptimize('Z:/tmp/nonexistent-image.jpg')
  assert.equal(result, false, 'disabled 时应返回 false（同步回退信号）')
})

test('disabled 模式下重复调用稳定返回 false（幂等降级）', async () => {
  const results = await Promise.all([
    enqueueImageOptimize('Z:/tmp/a.jpg'),
    enqueueImageOptimize('Z:/tmp/b.jpg'),
    enqueueImageOptimize('Z:/tmp/c.jpg')
  ])
  assert.deepEqual(results, [false, false, false])
})
