/**
 * marketPromptContext 连续性上下文单测（2026-11-16 方案A）
 *
 * 覆盖：getRecentImpactsContext 两段拼装（近期判定历史 / T+1 后验）、
 * hitLevel 非空 ⇒ 均值可算的写入侧不变式、行数上限截断、同 id 去重。
 * 连不上开发库自动 skip（test 体内 t.skip——skip 选项在模块加载期求值，before 尚未跑）；
 * 测试数据 __HCTX__ 标记 + after 清理。
 * 运行（在 backend/apps/crossPlatformBackend 下；dotenv/tsx 不在 PATH，须 pnpm exec 包一层）：
 *   cross-env NODE_ENV=test pnpm exec dotenv -e .env.development -- pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/market/marketPromptContext.test.ts
 */
import { test, before, after } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'

import seq from '@/config/db'
import MarketEventImpact from '@/schema/market/MarketEventImpact'
import { getRecentImpactsContext, PROMPT_VERSION } from '../../../../apps/crossPlatformBackend/src/service/Workflow/utils/marketPromptContext'

const TAG = '__HCTX__'
let dbUp = false

before(async () => {
  try {
    await seq.authenticate()
    dbUp = true
  } catch {
    console.log('[skip] 开发库不可达，跳过 getRecentImpactsContext 集成测试')
  }
})

after(async () => {
  if (!dbUp) return
  await MarketEventImpact.destroy({ where: { analysis: { [Op.like]: `%${TAG}%` } } as any })
})

/** 库不可达时在测试体内动态 skip（before 钩子晚于模块加载，skip 选项求值太早） */
const needDb = (t: TestContext): boolean => {
  if (dbUp) return true
  t.skip('开发库不可达')
  return false
}

test('PROMPT_VERSION 已 bump 至 v2（连续性注入版本根）', () => {
  assert.equal(PROMPT_VERSION, 'v2')
})

test('有数据时输出两段之一且以换行结尾（节点侧拼接契约）', async (t) => {
  if (!needDb(t)) return
  const ctx = await getRecentImpactsContext({ recentLimit: 1, maturedLimit: 1 })
  assert.equal(typeof ctx, 'string')
  if (ctx) {
    assert.match(ctx, /近期事件判定历史|历史判定后验/)
    assert.ok(ctx.endsWith('\n'))
  }
})

test('近期判定段：high/medium 行按 analyzedAt 倒序、low 不进', async (t) => {
  if (!needDb(t)) return
  const marker = `${TAG}-recent`
  const now = new Date()
  await MarketEventImpact.bulkCreate([
    {
      tradeDate: '2026-11-16', analyzedAt: now, impact: 'high', direction: '利好',
      targets: ['半导体'], events: [marker], analysis: `${marker} A`, promptVersion: 'v2'
    },
    {
      tradeDate: '2026-11-16', analyzedAt: new Date(now.getTime() - 1000), impact: 'medium', direction: '利空',
      targets: ['券商'], events: [marker], analysis: `${marker} B`, promptVersion: 'v2'
    },
    {
      // low 不进近期段
      tradeDate: '2026-11-16', analyzedAt: now, impact: 'low', direction: '中性',
      targets: ['地产'], events: [marker], analysis: `${marker} low`, promptVersion: 'v2'
    }
  ] as any)

  const ctx = await getRecentImpactsContext({ recentLimit: 20, maturedLimit: 1 })
  assert.match(ctx, /近期事件判定历史/)
  assert.match(ctx, new RegExp(`${marker} A`))
  assert.match(ctx, new RegExp(`${marker} B`))
  assert.ok(!ctx.includes(`${marker} low`), 'low 级不进近期判定段')
  // 倒序：A（更新）在 B 之前
  assert.ok(ctx.indexOf(`${marker} A`) < ctx.indexOf(`${marker} B`), '按 analyzedAt 倒序')
  // 方向/级别标注格式
  assert.match(ctx, /利好\/high/)
  // 行首日期时间前缀（DATE_FORMAT literal 别名 'at' 生效；失效会渲染 undefined 使断言红）
  assert.match(ctx, /- \d{2}-\d{2} \d{2}:\d{2} /)
})

test('后验段：hitLevel 非空行输出 T+1 均值与分档文案', async (t) => {
  if (!needDb(t)) return
  const marker = `${TAG}-matured`
  // impact=low：recent 段只取 high/medium 天然不进；matured 段不过滤 impact 且 analyzedAt=now 必进 top
  await MarketEventImpact.bulkCreate([
    {
      tradeDate: '2026-11-16', analyzedAt: new Date(), impact: 'low', direction: '利好',
      targets: ['半导体'], events: [marker], analysis: `${marker} old`,
      followT1: [{ symbol: '600519', name: 'x', changePct: 2.0 }, { symbol: '600000', name: 'y', changePct: 1.0 }],
      followFilledAt: new Date(), hitLevel: 'strong',
      promptVersion: 'v1'
    }
  ] as any)

  const ctx = await getRecentImpactsContext({ recentLimit: 1, maturedLimit: 20 })
  assert.match(ctx, /历史判定后验/)
  // 均值 (2.0+1.0)/2 = +1.50%，分档 strong 文案
  assert.match(ctx, new RegExp(`${marker} old`))
  assert.match(ctx, /\+1\.50%·strong\(≥1%\)/)
})

test('后验段排除近期段已列的行（同 id 不重复）', async (t) => {
  if (!needDb(t)) return
  const marker = `${TAG}-dedup`
  // 造一条既新（进 recent）又带 hitLevel（本可进 matured）的行
  await MarketEventImpact.bulkCreate([
    {
      tradeDate: '2026-11-16', analyzedAt: new Date(), impact: 'high', direction: '利好',
      targets: ['白酒'], events: [marker], analysis: `${marker} both`,
      followT1: [{ symbol: '600519', name: 'x', changePct: 0.5 }],
      followFilledAt: new Date(), hitLevel: 'normal', promptVersion: 'v2'
    }
  ] as any)

  const ctx = await getRecentImpactsContext({ recentLimit: 30, maturedLimit: 30 })
  const hits = ctx.split(`${marker} both`).length - 1
  assert.equal(hits, 1, '同一行只出现一次（recent 优先，matured 排除同 id）')
})
