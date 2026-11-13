/**
 * 邮件日报 dry-run（2026-11-13）：只采集+渲染，不发送、不写 last_sent_at
 * 目的：验证 eb182685 修复后 21:00 实际会发出什么
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx ../../../.temp/mail-report-dryrun.ts
 * 环境：默认指向生产库（与 .temp 只读脚本惯例一致），可 DRY_DB_HOST 覆盖
 */
// 必须在 db.ts 被 import 前写入（动态 import 才保证顺序）
process.env.DATABASE_HOST = process.env.DRY_DB_HOST || '122.51.117.18'
process.env.DATABASE_PORT = process.env.DRY_DB_PORT || '23303'
process.env.DATABASE_NAME = process.env.DRY_DB_NAME || 'admin_project'
process.env.USER_NAME = process.env.DRY_DB_USER || 'root'
process.env.DATABASE_PASSWORD = process.env.DRY_DB_PASS || 'mysql_azHdJz'

async function main() {
  const { mailReportService } = await import('@/service/Report/MailReportService')
  const { renderReportText } = await import('@/service/Report/renderReportText')
  const data = await mailReportService.fillBacklog(await mailReportService.collectReport())
  console.log('======== 纯文本渲染（21:00 将发出的正文）========')
  console.log(renderReportText(data))
  console.log('======== 关键字段校验 ========')
  console.log('jobHealth 条数:', data.jobHealth.length, '(修复前恒为 0)')
  console.log('异常任务:', JSON.stringify(data.jobHealth.filter(j => j.status !== 'success' && j.status !== 'running')))
  console.log('running 任务(不点名):', JSON.stringify(data.jobHealth.filter(j => j.status === 'running').map(j => j.name)))
  console.log('TMDB 刮削:', data.pipeline.metaEnriched, '(修复前恒为 0)')
  console.log('建树:', data.pipeline.treesBuilt, '| 新增收录:', data.ingest.newTotal)
  process.exit(0)
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
