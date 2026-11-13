/**
 * jobRegistry + BUILTIN_JOB_SEEDS 完整性单测（方案 §5 cron 行）
 *
 * 覆盖：19 个 job 类型全部注册、注册表键与 job 实例 type 互相一致、
 * getJobTypes() 每类型带 configSchema、18 条 seed 关键字段非空且类型全部可注册、
 * cron/interval 调度参数一致性、外部副作用类 seed 默认停用（安全契约）、
 * jobs/ 目录文件与注册表键一一对应。
 *
 * 红线：本文件只读注册表与 seed 常量，绝不执行任何 job。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/registry.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { jobRegistry, getJobTypes, BaseJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs'
import { BUILTIN_JOB_SEEDS } from '../../../../apps/crossPlatformBackend/src/cron/index'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

// 网络零外呼守卫（方案 §6）：注册表快照断言全程零外呼
before(() => patchNetworkGuard())
after(async () => {
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 注册表 20 类型快照（2026-11-09 市场情报 marketOutlookBackfill 加入；新增 job 时同步更新） */
const EXPECTED_TYPES = [
  'panCrawl', 'seoPush', 'dataClean', 'shareMaintain', 'shareHealth', 'alertCheck',
  'resupply', 'tvFollow', 'aiReview', 'tmdbIngest', 'treeRefresh', 'mailReport',
  'contentDedup', 'quarkKeepAlive', 'quarkDirectUrlWarm', 'itemAutoMatch', 'metaEnrich',
  'telegramChannel', 'workflowTrigger', 'marketOutlookBackfill'
].sort()

/** 产生真实外部副作用的 job（爬虫/TMDB/搜索写库/TG）：seed 必须默认停用，管理员手动启用 */
const EXTERNAL_ACTION_TYPES = [
  'panCrawl', 'resupply', 'tvFollow', 'tmdbIngest', 'aiReview', 'telegramChannel', 'workflowTrigger', 'treeRefresh'
]

test('① jobRegistry 20 个任务类型全部注册，无多余无缺失', () => {
  assert.deepEqual(Object.keys(jobRegistry).sort(), EXPECTED_TYPES)
  assert.equal(Object.keys(jobRegistry).length, 20)
})

test('② 每个注册项可实例化、extends BaseJob、实例 type 与注册键一致、元信息非空', () => {
  for (const [type, JobClass] of Object.entries(jobRegistry)) {
    const job = new JobClass()
    assert.ok(job instanceof BaseJob, `${type} 应继承 BaseJob`)
    assert.equal(job.type, type, `注册键 ${type} 与实例 type ${job.type} 应一致`)
    assert.ok(job.name.length > 0, `${type} 的 name 非空`)
    assert.ok(job.description.length > 0, `${type} 的 description 非空`)
  }
})

test('③ getJobTypes() 返回 20 项，每项带 configSchema（fields 数组，字段含 key/label/type）', () => {
  const types = getJobTypes()
  assert.equal(types.length, 20)
  assert.deepEqual(types.map(t => t.type).sort(), EXPECTED_TYPES)

  for (const t of types) {
    assert.ok(Array.isArray(t.configSchema.fields), `${t.type} configSchema.fields 应为数组`)
    for (const field of t.configSchema.fields) {
      assert.ok(field.key && field.label && field.type, `${t.type} schema 字段 ${JSON.stringify(field)} 缺 key/label/type`)
    }
  }
})

test('④ BUILTIN_JOB_SEEDS 共 22 条（seoPush 无 seed 属 registry-only），类型全部已注册', () => {
  assert.equal(BUILTIN_JOB_SEEDS.length, 22)
  const seedTypes = BUILTIN_JOB_SEEDS.map(s => s.type)
  for (const t of seedTypes) {
    assert.ok(jobRegistry[t], `seed 类型 ${t} 必须已在 jobRegistry 注册`)
  }
  // seoPush 历史行由生产库承载，无内置 seed（文档口径）；workflowTrigger 有四条内置 seed
  // （通用 30min + 市场情报科技 + 市场情报国债红利低波 + 全市场ETF采集 pan_market）
  // → seed 条数 22、唯一类型数 19（workflowTrigger 多条不增唯一数）
  assert.ok(!seedTypes.includes('seoPush'), 'seoPush 不应有内置 seed')
  assert.deepEqual(new Set(seedTypes).size, 19, 'seed 类型不应重复（workflowTrigger 允许多条）')
})

test('⑤ seed 关键字段非空 + 调度参数与 scheduleType 一致', () => {
  for (const seed of BUILTIN_JOB_SEEDS) {
    assert.ok(seed.name.length > 0, `${seed.type} name 非空`)
    assert.ok(seed.description.length > 0, `${seed.type} description 非空`)
    assert.ok(['cron', 'interval', 'once'].includes(seed.scheduleType), `${seed.type} scheduleType 合法`)

    if (seed.scheduleType === 'cron') {
      assert.ok(typeof seed.schedule === 'string' && seed.schedule.trim().length > 0, `${seed.type} cron 型必须有 schedule 表达式`)
      assert.ok(seed.schedule.trim().split(/\s+/).length === 5, `${seed.type} cron 表达式应为 5 字段`)
    }
    if (seed.scheduleType === 'interval') {
      assert.ok((seed.intervalValue ?? 0) >= 1, `${seed.type} interval 型 intervalValue 应 ≥ 1`)
      assert.ok(['minute', 'hour', 'day'].includes(seed.intervalUnit ?? ''), `${seed.type} intervalUnit 合法`)
    }
  }
})

test('⑥ 安全契约：外部副作用类 seed（爬虫/TMDB/TG/搜索写库/树爬取/工作流）默认停用', () => {
  for (const seed of BUILTIN_JOB_SEEDS) {
    if (EXTERNAL_ACTION_TYPES.includes(seed.type)) {
      assert.equal(seed.enabled, false, `外部副作用任务 ${seed.type} 的 seed 必须 enabled:false（由管理员手动启用）`)
    } else {
      assert.equal(seed.enabled, true, `纯读库/内部任务 ${seed.type} 预期默认启用`)
    }
  }
})

test('⑦ jobs/ 目录文件与注册表键一一对应（新增 job 漏注册会被此用例抓出）', () => {
  const jobsDir = path.resolve(__dirname, '../../../../apps/crossPlatformBackend/src/cron/jobs')
  const jobFiles = fs
    .readdirSync(jobsDir)
    .filter(f => f.endsWith('.job.ts') && f !== 'base.job.ts')
    .map(f => f.replace(/\.job\.ts$/, ''))
    .sort()

  assert.deepEqual(jobFiles, EXPECTED_TYPES, 'jobs/ 目录 *.job.ts 文件基名应与注册表键完全一致')
})
