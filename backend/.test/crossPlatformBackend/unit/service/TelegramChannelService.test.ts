/**
 * TelegramChannelService 单元测试（方案 §5 svc 矩阵：TG 频道抓取的可安全测试面）
 *
 * 覆盖：
 *   ① 导出常量契约（镜像基址 / 游标前缀 / 超时）
 *   ② pullChannels：外呼被网络守卫拦截 → hadError=true、stats fetched=-1 形态、totalCreated=0
 *   ③ 多频道逐一失败聚合（两频道 → stats 长度 2）
 * 手法：CronConfigRepository.prototype.getJson 就地补丁（镜像配置走默认 t.me）；
 *       requestWithTimeout 为命名函数导出（ESM live binding 无法就地 stub），
 *       外呼路径由文件头守卫真实拦截——恰好构成「失败分支 + 零真实外呼」的可验证面。
 *       成功路径（解析/游标推进/入库循环）依赖可注入的 HTTP 假件，src 未提供——见未覆盖清单。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/TelegramChannelService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import {
  pullChannels,
  MIRROR_BASE_KEY,
  MIRROR_BASE_DEFAULT,
  CURSOR_PREFIX,
  FETCH_TIMEOUT_MS
} from '../../../../apps/crossPlatformBackend/src/service/TelegramChannelService'
import CronConfigRepository from '../../../../apps/crossPlatformBackend/src/repository/CronConfigRepository'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

/**
 * 补丁 cron_config 读取：P0-1 fail fast 后镜像基址必须显式配置——
 * 这里为 mirror key 返回合法 https://t.me（dev 显式配置口径），其余 key 仍走 defaultValue（游标等）。
 */
function stubCronConfig(): () => void {
  return patch(CronConfigRepository.prototype as any, 'getJson', async <T>(key: string, defaultValue: T) => {
    if (key === MIRROR_BASE_KEY) return MIRROR_BASE_DEFAULT as T
    return defaultValue
  })
}

test('① 导出常量契约：镜像键 / 默认基址 / 游标前缀 / 抓取超时', () => {
  assert.equal(MIRROR_BASE_KEY, 'telegramChannelMirror')
  assert.equal(MIRROR_BASE_DEFAULT, 'https://t.me')
  assert.equal(CURSOR_PREFIX, 'telegramChannelCursor:')
  assert.equal(FETCH_TIMEOUT_MS, 20_000)
})

test('② pullChannels：外呼被守卫拦截 → hadError + 失败占位统计（零真实外呼）', async () => {
  const restore = stubCronConfig()
  try {
    const result = await pullChannels({ channels: ['ut_channel_x'], jobId: 'ut-job-1' })
    assert.equal(result.hadError, true, 't.me 抓取被守卫拦截 → 频道级失败')
    assert.equal(result.totalCreated, 0)
    assert.equal(result.stats.length, 1)
    assert.deepEqual(result.stats[0], {
      channel: 'ut_channel_x',
      fetched: -1,
      parsed: -1,
      created: -1,
      skipped: -1,
      cursor: -1
    }, '失败频道的统计为 -1 占位形态（对齐源码契约）')
  } finally {
    restore()
  }
})

test('③ pullChannels：多频道逐一失败，统计聚合完整', async () => {
  const restore = stubCronConfig()
  try {
    const result = await pullChannels({ channels: ['ut_ch_a', 'ut_ch_b'], jobId: 'ut-job-2', logPrefix: 'UT' })
    assert.equal(result.hadError, true)
    assert.deepEqual(result.stats.map((s) => s.channel), ['ut_ch_a', 'ut_ch_b'])
    assert.equal(result.totalCreated, 0)
  } finally {
    restore()
  }
})
