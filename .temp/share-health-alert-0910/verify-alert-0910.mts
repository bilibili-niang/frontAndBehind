/**
 * R12 自测：AlertService 端到端 + CronController alert-config 直调（S2.1~S2.4）
 *
 * 不起完整后端（bootstrap 会触发生产爬取）。用 mock ctx 直调 controller 方法，
 * webhook 发送走本地接收器 .temp/webhook-receiver-0910.mjs（需先起）。
 *
 * 断言：
 *  S2.1 未配置时 checkAndNotify 不抛错、alert_state 落库
 *  S2.2 爬取任务连续失败命中 pantask:panCrawl（当前生产库真实故障：UAPI key 空）
 *  S2.3 节流：配 webhook 后连调 2 次，仅第一次实际 POST
 *  S2.4 webhook 收到的 JSON 含 title/text/timestamp/source
 *  +   controller getAlertConfig/updateAlertConfig mock ctx 可用
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-alert-0910.mts
 */
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { alertService } = await import('../../backend/apps/crossPlatformBackend/src/service/Cron/AlertService')
const { CronController } = await import('../../backend/apps/crossPlatformBackend/src/controller/Cron/CronController')
const { default: ShareHealthController } = await import('../../backend/apps/crossPlatformBackend/src/controller/Share/ShareHealthController')
const { default: CronConfigRepository } = await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository')

// 重置节流状态（前一轮测试可能已推进时钟）
await new CronConfigRepository().setJson('alert_state', { lastAlertAt: {} }, '管线告警节流状态（R12）')

const RECEIVED = 'Z:/frontAndBehind/.temp/share-health-alert-0910/webhook-received-0910.json'

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

/** 极简 mock ctx：直调 controller 方法 */
function mockCtx(body?: any) {
  return { body: undefined as any, status: 0, request: { body: body || {} }, parsed: { body: body || {} } } as any
}

async function main() {
  // ---- S2.1 未配置（webhookUrl 空）----
  await alertService.updateAlertConfig({ webhookUrl: '' })
  const r1 = await alertService.checkAndNotify()
  assert(Array.isArray(r1.alerts), 'S2.1 checkAndNotify 不抛错且返回 alerts 数组', `命中 ${r1.alerts.length}`)

  // ---- S2.2 连续失败命中 ----
  const pantask = r1.alerts.find(a => a.key === 'pantask:panCrawl')
  assert(!!pantask, 'S2.2 爬取任务连续失败命中 pantask:panCrawl', pantask?.title || '')

  // ---- S2.4 + S2.3 配 webhook 后端到端 + 节流 ----
  if (fs.existsSync(RECEIVED)) fs.unlinkSync(RECEIVED)
  await alertService.updateAlertConfig({ webhookUrl: 'http://127.0.0.1:39099/hook', throttleMinutes: 60 })

  const r2 = await alertService.checkAndNotify()
  await new Promise(r => setTimeout(r, 500))
  const receivedOnce = fs.existsSync(RECEIVED)
  assert(receivedOnce, 'S2.4 webhook 收到 POST', receivedOnce ? fs.readFileSync(RECEIVED, 'utf8').slice(0, 120) : '')
  if (receivedOnce) {
    const payload = JSON.parse(fs.readFileSync(RECEIVED, 'utf8'))
    assert(!!payload.title && !!payload.text && !!payload.timestamp && payload.source === 'zandian-pipeline', 'S2.4 payload 含 title/text/timestamp/source')
  }

  // 第二次：节流窗口内，不再发送（文件不更新）
  const mtime1 = fs.statSync(RECEIVED).mtimeMs
  await new Promise(r => setTimeout(r, 1100))
  const r3 = await alertService.checkAndNotify()
  await new Promise(r => setTimeout(r, 500))
  const mtime2 = fs.existsSync(RECEIVED) ? fs.statSync(RECEIVED).mtimeMs : mtime1
  assert(mtime1 === mtime2, 'S2.3 节流生效（窗口内不重发）', `sent 第二轮=${r3.sent.length}`)

  // ---- controller 直调 ----
  const c = new CronController()
  const ctxGet = mockCtx()
  await (c as any).getAlertConfig(ctxGet)
  const cfg = ctxGet.body?.data
  assert(ctxGet.body?.success === true && cfg?.webhookUrl === 'http://127.0.0.1:39099/hook', 'GET /cron/alert-config mock 调用成功')

  const ctxPut = mockCtx({ webhookUrl: 'http://127.0.0.1:39099/hook', throttleMinutes: 30 })
  await (c as any).updateAlertConfig(ctxPut)
  assert(ctxPut.body?.success === true && ctxPut.body?.data?.throttleMinutes === 30, 'PUT /cron/alert-config mock 更新成功')

  const ctxBad = mockCtx({ webhookUrl: 123 })
  await (c as any).updateAlertConfig(ctxBad)
  assert(ctxBad.body?.success === false, 'PUT 非法 webhookUrl 被拒')

  // ---- ShareHealthController 直调（补 S1.5 静态链路）----
  const hc = new (ShareHealthController as any)()
  const ctxLatest = mockCtx()
  await hc.latest(ctxLatest)
  assert(ctxLatest.body?.success === true && !!ctxLatest.body?.data?.metrics?.total, 'GET /admin/share-health/latest mock 调用成功', `total=${ctxLatest.body?.data?.metrics?.total}`)
  const ctxList = mockCtx()
  ctxList.query = { current: 1, size: 5 }
  await hc.snapshots(ctxList)
  assert(ctxList.body?.success === true && Array.isArray(ctxList.body?.data?.records), 'GET /admin/share-health/snapshots mock 调用成功')

  // ---- 还原：webhookUrl 清空（避免生产残留测试配置）----
  await alertService.updateAlertConfig({ webhookUrl: '', throttleMinutes: 60 })
  console.log('\n（测试 webhookUrl 已清空还原）')

  console.log(failed === 0 ? '\n=== S2.1~S2.4 + controller 直调 全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exit(1) })
