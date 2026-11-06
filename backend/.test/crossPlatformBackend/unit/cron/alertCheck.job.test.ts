/**
 * AlertCheckJob + AlertService 告警规则判定单测（方案 §5 cron 行：阈值分支）
 *
 * 覆盖：调度连续失败阈值命中/断连、爬取任务连续失败阈值、无告警分支、
 * webhook 未配置仅记录（不推进节流）、节流抑制与窗口过期、发送成功推进节流时钟、
 * job.execute 消息组装、configSchema 空字段契约。
 *
 * 测试手法（红线保障）：alertService 为单例对象 → 实例属性替换四个 repo 为 stub；
 * webhook 发送路径直接替换实例方法 sendWebhook，全程零外呼。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/alertCheck.job.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { AlertCheckJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/alertCheck.job'
import { alertService } from '../../../../apps/crossPlatformBackend/src/service/Cron/AlertService/index'
import type { JobContext } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard, markNetworkCase } from '../../helpers/no-network'
import log4js from 'log4js'

// ---------- 单例属性替换（含还原快照） ----------
const svc = alertService as any
const origConfigRepo = svc.configRepo
const origCronJobRepo = svc.cronJobRepo
const origCronLogRepo = svc.cronLogRepo
const origPanCrawlTaskRepo = svc.panCrawlTaskRepo
const origSendWebhook = svc.sendWebhook

const rec = { setJson: [] as any[], webhook: [] as any[] }

/** 注入告警配置与各 repo 返回值（每个用例自带参数，互不依赖） */
function patchAlertEnv(opts: {
  config?: Partial<{ webhookUrl: string; consecutiveFailures: number; taskConsecutiveFailures: number; throttleMinutes: number }>
  failedJobs?: Array<{ id: string; name: string; lastRunMessage?: string }>
  scheduledStatuses?: string[]
  crawlRows?: Array<{ status: string | null; errorMessage: string | null }>
  state?: { lastAlertAt?: Record<string, string> }
  webhookOk?: boolean
}) {
  const config = { webhookUrl: '', consecutiveFailures: 3, taskConsecutiveFailures: 3, throttleMinutes: 60, ...opts.config }
  rec.setJson.length = 0
  rec.webhook.length = 0

  svc.configRepo = {
    getJson: async (key: string, defaultValue: unknown) => {
      if (key === 'alert_config') return { ...defaultValue, ...config }
      if (key === 'alert_state') return opts.state ?? {}
      return defaultValue
    },
    setJson: async (...a: any[]) => {
      rec.setJson.push(a)
    }
  }
  svc.cronJobRepo = {
    listEnabledFailed: async () => opts.failedJobs ?? []
  }
  svc.cronLogRepo = {
    listRecentScheduledStatuses: async () => opts.scheduledStatuses ?? []
  }
  svc.panCrawlTaskRepo = {
    listRecentWithErrors: async () => opts.crawlRows ?? []
  }
  svc.sendWebhook = async (alert: { key: string }, url: string) => {
    rec.webhook.push({ key: alert.key, url })
    return opts.webhookOk !== false
  }
}

before(() => patchNetworkGuard())
after(async () => {
  svc.configRepo = origConfigRepo
  svc.cronJobRepo = origCronJobRepo
  svc.cronLogRepo = origCronLogRepo
  svc.panCrawlTaskRepo = origPanCrawlTaskRepo
  svc.sendWebhook = origSendWebhook
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const job = new AlertCheckJob()
const ctx: JobContext = { logId: 't-log', jobId: 't-job', triggerType: 'scheduled' }

test('① 调度连续失败达阈值：3 连 failed → 命中 job 告警，标题/详情取自任务行', async () => {
  markNetworkCase('① 调度连续失败阈值')
  patchAlertEnv({
    failedJobs: [{ id: 'j1', name: '任务A', lastRunMessage: '连接超时' }],
    scheduledStatuses: ['failed', 'failed', 'failed']
  })
  const res = await alertService.checkAndNotify()
  assert.equal(res.alerts.length, 1)
  assert.equal(res.alerts[0].key, 'job:j1')
  assert.match(res.alerts[0].title, /连续失败 3 次：任务A/)
  assert.equal(res.alerts[0].detail, '连接超时')
})

test('② 连击被非 failed 打断：failed/success/failed → 连击数 2 < 阈值 3 → 不告警', async () => {
  markNetworkCase('② 断连击分支')
  patchAlertEnv({
    failedJobs: [{ id: 'j1', name: '任务A' }],
    scheduledStatuses: ['failed', 'success', 'failed', 'failed']
  })
  const res = await alertService.checkAndNotify()
  assert.equal(res.alerts.length, 0)
  assert.deepEqual(res.sent, [])
})

test('③ 爬取任务连续失败：3 条 failed → pantask 告警，detail 取最近失败原因；2 条不足阈值不告警', async () => {
  markNetworkCase('③ 爬取任务阈值')
  patchAlertEnv({
    crawlRows: [
      { status: 'failed', errorMessage: 'net down' },
      { status: 'failed', errorMessage: 'net down 2' },
      { status: 'failed', errorMessage: null }
    ]
  })
  const res = await alertService.checkAndNotify()
  const task = res.alerts.find(a => a.key === 'pantask:panCrawl')
  assert.ok(task, '3 连 failed 应命中爬取任务告警')
  assert.match(task!.title, /爬取任务连续失败 3 次/)
  assert.match(task!.detail, /net down/, 'detail 应取最近一条失败原因')

  // 不足阈值
  patchAlertEnv({ crawlRows: [{ status: 'failed', errorMessage: 'x' }, { status: 'failed', errorMessage: null }, { status: 'success', errorMessage: null }] })
  const res2 = await alertService.checkAndNotify()
  assert.equal(res2.alerts.length, 0)
})

test('④ 无告警分支：零失败任务 + 零失败爬取 → alerts/sent 双空', async () => {
  markNetworkCase('④ 无告警')
  patchAlertEnv({})
  const res = await alertService.checkAndNotify()
  assert.deepEqual(res.alerts, [])
  assert.deepEqual(res.sent, [])
})

test('⑤ webhookUrl 未配置：命中告警仅记录不发送，且不推进节流时钟', async () => {
  markNetworkCase('⑤ 未配 webhook 仅记录')
  patchAlertEnv({ crawlRows: [{ status: 'failed', errorMessage: 'x' }, { status: 'failed', errorMessage: null }, { status: 'failed', errorMessage: null }] })
  const res = await alertService.checkAndNotify()

  assert.equal(res.alerts.length, 1, '告警仍应命中')
  assert.deepEqual(res.sent, [], '未配置 webhook 时 sent 为空')
  assert.equal(rec.setJson.length, 0, '仅记录不推进节流时钟（避免空窗语义）')
  assert.equal(rec.webhook.length, 0)
})

test('⑥ 节流抑制：上次告警在节流窗口内 → 过滤不发送、不推进时钟', async () => {
  markNetworkCase('⑥ 节流抑制')
  const nowIso = new Date(Date.now() - 10 * 60 * 1000).toISOString() // 10 分钟前告警过
  patchAlertEnv({
    crawlRows: [{ status: 'failed', errorMessage: 'x' }, { status: 'failed', errorMessage: null }, { status: 'failed', errorMessage: null }],
    config: { webhookUrl: 'https://hook.example/x', throttleMinutes: 60 },
    state: { lastAlertAt: { 'pantask:panCrawl': nowIso } }
  })
  const res = await alertService.checkAndNotify()
  assert.equal(res.alerts.length, 1, '告警命中但被节流')
  assert.deepEqual(res.sent, [], '节流窗口内不应发送')
  assert.equal(rec.setJson.length, 0)
})

test('⑦ 节流窗口过期 + 发送成功：发出并推进节流时钟（仅对已发送 key）', async () => {
  markNetworkCase('⑦ 节流过期发送')
  patchAlertEnv({
    crawlRows: [{ status: 'failed', errorMessage: 'x' }, { status: 'failed', errorMessage: null }, { status: 'failed', errorMessage: null }],
    failedJobs: [{ id: 'j9', name: '任务B' }],
    scheduledStatuses: ['failed', 'failed', 'failed'],
    config: { webhookUrl: 'https://hook.example/x', throttleMinutes: 60 },
    webhookOk: true
  })
  const res = await alertService.checkAndNotify()

  assert.equal(res.alerts.length, 2)
  assert.deepEqual(res.sent.sort(), ['job:j9', 'pantask:panCrawl'])
  assert.equal(rec.webhook.length, 2)
  // 节流状态推进：仅写 sent 的 key
  assert.equal(rec.setJson.length, 1)
  const [stateKey, nextState] = rec.setJson[0]
  assert.equal(stateKey, 'alert_state')
  assert.ok(nextState.lastAlertAt['pantask:panCrawl'])
  assert.ok(nextState.lastAlertAt['job:j9'])
})

test('⑧ job.execute 消息组装：命中 N 发出 M + titles 拼接；零告警走「巡检完成，无异常」', async () => {
  markNetworkCase('⑧ job 消息组装')
  patchAlertEnv({
    failedJobs: [{ id: 'j1', name: '任务A' }],
    scheduledStatuses: ['failed', 'failed', 'failed'],
    config: { webhookUrl: 'https://hook.example/x' }
  })
  const res = await job.execute({}, ctx)
  assert.equal(res.success, true)
  assert.match(res.message, /命中 1 项告警，发出 1 项：定时任务连续失败 3 次：任务A/)
  assert.equal(res.data!.alertCount, 1)
  assert.equal(res.data!.sentCount, 1)

  // 未配 webhook：命中但发出 0（仅记录语义）
  patchAlertEnv({
    failedJobs: [{ id: 'j1', name: '任务A' }],
    scheduledStatuses: ['failed', 'failed', 'failed']
  })
  const silent = await job.execute({}, ctx)
  assert.match(silent.message, /命中 1 项告警，发出 0 项：/)

  patchAlertEnv({})
  const empty = await job.execute({}, ctx)
  assert.equal(empty.message, '巡检完成，无异常')
  assert.deepEqual(empty.data, { alertCount: 0, sentCount: 0 })
})

test('⑨ configSchema 空字段契约：阈值/webhook 单一数据源在 cron_config，任务级零配置', () => {
  assert.deepEqual(job.getConfigSchema(), { fields: [] })
  // validateConfig 对空 schema 恒通过
  assert.deepEqual(job.validateConfig({}), { valid: true, errors: [] })
})
