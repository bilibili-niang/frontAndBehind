/**
 * SeoPushJob + MailReportJob 参数组装/消息汇编单测（方案 §5 cron 行：结构简单 job 的可独立部分）
 *
 * 覆盖：seoPush 引擎列表缺省全量/显式传参、triggerType 映射（manual/cron）、
 * summary 汇编消息；mailReport dryRun 采集不发送、send 路径收件人拼接、
 * preCheck 凭据探活 true/false 分支、configSchema 契约。
 *
 * 测试手法（红线保障——推送/发信绝不真实发生）：
 * - seoCronService / mailReportService 均为单例对象 → 实例方法替换；
 * - runCronPush / collectReport / fillBacklog / send / loadConfig 全部 stub，
 *   推送引擎与 SMTP 全程零触网。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 * pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/cron/seoPush.mailReport.job.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { SeoPushJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/seoPush.job'
import { seoCronService } from '../../../../apps/crossPlatformBackend/src/service/SeoCronService/index'
import { MailReportJob } from '../../../../apps/crossPlatformBackend/src/cron/jobs/mailReport.job'
import { mailReportService } from '../../../../apps/crossPlatformBackend/src/service/Report/MailReportService'
import type { JobContext } from '../../../../apps/crossPlatformBackend/src/cron/types'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'
import log4js from 'log4js'

// ---------- 单例属性替换（含还原快照） ----------
const seo = seoCronService as any
const mail = mailReportService as any
const origRunCronPush = seo.runCronPush
const origCollectReport = mail.collectReport
const origFillBacklog = mail.fillBacklog
const origSend = mail.send
const origLoadConfig = mail.loadConfig

const rec = { runCronPush: [] as any[], mailSend: [] as any[] }
let runCronPushResult: any = null
let collectReportResult: any = null
let fillBacklogResult: any = null
let sendResult: any = null
let loadConfigErr: Error | null = null

before(() => {
  patchNetworkGuard()
  seo.runCronPush = async (...args: any[]) => {
    rec.runCronPush.push(args)
    return runCronPushResult
  }
  mail.collectReport = async () => collectReportResult
  mail.fillBacklog = async (data: any) => fillBacklogResult ?? data
  mail.send = async (data: any) => {
    rec.mailSend.push(data)
    return sendResult
  }
  mail.loadConfig = async () => {
    if (loadConfigErr) throw loadConfigErr
    return { smtpHost: 'smtp.test', to: ['a@x.com'] }
  }
})

after(async () => {
  seo.runCronPush = origRunCronPush
  mail.collectReport = origCollectReport
  mail.fillBacklog = origFillBacklog
  mail.send = origSend
  mail.loadConfig = origLoadConfig
  restoreNetworkGuard()
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const seoJob = new SeoPushJob()
const mailJob = new MailReportJob()
const ctx = (triggerType: 'scheduled' | 'manual'): JobContext => ({ logId: 't-log', jobId: 't-job', triggerType })
const resetRec = () => {
  rec.runCronPush.length = 0
  rec.mailSend.length = 0
}

// ================= SeoPushJob =================

test('① seoPush 缺省引擎：不传 engines → 全量 5 引擎，triggerType=scheduled 映射 cron', async () => {
  resetRec()
  runCronPushResult = {
    totalUrls: 10,
    durationMs: 5,
    engines: [
      { engine: 'bing', ok: 10, fail: 0 },
      { engine: 'baidu', ok: 0, fail: 1 }
    ]
  }
  const res = await seoJob.execute({}, ctx('scheduled'))

  assert.equal(rec.runCronPush.length, 1)
  const [trigger, engines] = rec.runCronPush[0]
  assert.equal(trigger, 'cron', 'scheduled 触发应映射为 cron')
  assert.deepEqual(engines, ['bing', 'indexnow', 'yandex', 'google_sitemap', 'baidu'], '缺省应全量推送')

  assert.equal(res.success, true)
  assert.equal(res.message, '推送完成：1/2 个引擎成功，共 10 条 URL')
  assert.equal(res.data!.totalUrls, 10)
})

test('①-2 seoPush 全引擎 0 成功：success=false + 失败明细消息（2026-11-13 零效口径）', async () => {
  resetRec()
  runCronPushResult = {
    totalUrls: 18011,
    durationMs: 20500,
    engines: [{ engine: 'google_sitemap', ok: 0, fail: 1 }]
  }
  const res = await seoJob.execute({}, ctx('scheduled'))

  assert.equal(res.success, false)
  assert.equal(res.message, '推送失败：全部引擎 0 成功（google_sitemap fail=1），共 18011 条 URL')
})

test('② seoPush 显式引擎 + 手动触发：engines 直传、triggerType 映射 manual', async () => {
  resetRec()
  runCronPushResult = { totalUrls: 3, durationMs: 1, engines: [{ engine: 'bing', ok: 3, fail: 0 }] }
  const res = await seoJob.execute({ engines: ['bing'] }, ctx('manual'))

  const [trigger, engines] = rec.runCronPush[0]
  assert.equal(trigger, 'manual', 'manual 触发应原样映射')
  assert.deepEqual(engines, ['bing'])
  assert.equal(res.message, '推送完成：1/1 个引擎成功，共 3 条 URL')
})

test('③ seoPush configSchema：select multiple，5 个引擎选项', () => {
  const schema = seoJob.getConfigSchema()
  assert.equal(schema.fields.length, 1)
  const enginesField = schema.fields[0]
  assert.equal(enginesField.key, 'engines')
  assert.equal(enginesField.type, 'select')
  assert.equal(enginesField.multiple, true)
  assert.deepEqual(enginesField.options!.map(o => o.value), ['bing', 'indexnow', 'yandex', 'google_sitemap', 'baidu'])

  // validateConfig 联动：multiple 不参与 options 校验（BaseJob 契约）
  assert.deepEqual(seoJob.validateConfig({ engines: ['bing'] }), { valid: true, errors: [] })
})

// ================= MailReportJob =================

/** 极小 ReportData 形状（只含消息汇编用到的字段） */
const reportData = () => ({ health: { total: 100, rates: { treeRate: 42 } }, ingest: { newTotal: 5 } })

test('④ mailReport dryRun：只采集渲染不发送（send 绝不触达），消息含新增/总数', async () => {
  resetRec()
  collectReportResult = reportData()
  fillBacklogResult = reportData()
  sendResult = { to: [] }

  const res = await mailJob.execute({ dryRun: true }, ctx('scheduled'))

  assert.equal(res.success, true)
  assert.equal(rec.mailSend.length, 0, 'dryRun 绝不发送（红线）')
  assert.equal(res.message, 'dryRun 采集完成（未发送）：新增 5，总数 100')
  assert.equal(res.data!.health.total, 100)
})

test('⑤ mailReport 发送路径：收件人拼接进消息，data 透传采集结果', async () => {
  resetRec()
  collectReportResult = reportData()
  fillBacklogResult = reportData()
  sendResult = { to: ['a@x.com', 'b@x.com'] }

  const res = await mailJob.execute({ dryRun: false }, ctx('scheduled'))

  assert.equal(rec.mailSend.length, 1)
  assert.equal(res.message, '日报已发送至 a@x.com,b@x.com：新增 5 / 总数 100 / 建树率 42%')
  assert.equal(res.data!.ingest.newTotal, 5)
})

test('⑥ mailReport preCheck 凭据探活：loadConfig 成功 → true；抛错 → false（不外抛）', async () => {
  loadConfigErr = null
  assert.equal(await mailJob.preCheck(), true)

  loadConfigErr = new Error('SMTP 凭据未配置')
  assert.equal(await mailJob.preCheck(), false, '凭据缺失应静默判 false（落 cron_log 可见）')
  loadConfigErr = null
})

test('⑦ mailReport configSchema 契约：dryRun 默认 false', () => {
  const schema = mailJob.getConfigSchema()
  assert.equal(schema.fields.length, 1)
  assert.equal(schema.fields[0].key, 'dryRun')
  assert.equal(schema.fields[0].type, 'boolean')
  assert.equal(schema.fields[0].default, false)
})
