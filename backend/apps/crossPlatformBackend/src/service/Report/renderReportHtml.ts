/**
 * 日报 HTML 渲染（纯函数，无 ORM 依赖——单测可直接 import）
 * 邮件客户端兼容约束：内联样式、表格布局、不依赖外部 CSS/JS；主色沿用攒点工具品牌蓝。
 */
import type { ReportData } from './MailReportService'

export type { ReportData }

const fmt = (iso: string) => new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })

const CARD = 'background:#ffffff;border:1px solid #e8edf5;border-radius:12px;padding:18px 20px;margin:0 0 16px'
const H = 'font-size:15px;font-weight:700;color:#1a2233;margin:0 0 12px;letter-spacing:0.5px'
const SUB = 'color:#7a8499;font-size:12px;margin:0'

/** 指标卡片格 */
function tile(value: string, label: string, color = '#1a2233'): string {
  return `<td width="25%" align="center" style="padding:10px 4px;">
    <div style="font-size:22px;font-weight:800;color:${color};font-family:'Helvetica Neue',Arial,sans-serif;">${value}</div>
    <div style="font-size:12px;color:#7a8499;margin-top:4px;">${label}</div>
  </td>`
}

/** 平台/来源分布条 */
function bar(label: string, n: number, max: number, color: string): string {
  const pct = max > 0 ? Math.max(4, Math.round((n / max) * 100)) : 4
  return `<tr>
    <td width="90px" style="padding:3px 8px 3px 0;font-size:12px;color:#4a5568;white-space:nowrap;">${label}</td>
    <td><div style="background:#eef2f8;border-radius:4px;height:16px;">
      <div style="background:${color};border-radius:4px;height:16px;width:${pct}%;"></div>
    </div></td>
    <td width="44px" align="right" style="padding-left:8px;font-size:12px;font-weight:700;color:#1a2233;white-space:nowrap;">${n}</td>
  </tr>`
}

function sectionRow(k: string, v: string, vColor = '#1a2233'): string {
  return `<tr>
    <td style="padding:5px 0;font-size:13px;color:#7a8499;">${k}</td>
    <td align="right" style="padding:5px 0;font-size:13px;font-weight:700;color:${vColor};">${v}</td>
  </tr>`
}

export function renderReportHtml(data: ReportData): string {
  const { health, ingest, pipeline, backlog, jobHealth } = data
  const maxPlatform = Math.max(...ingest.byPlatform.map(p => p.n), 1)
  const platformBars = ingest.byPlatform
    .slice(0, 6)
    .map(p => bar(p.platform, p.n, maxPlatform, '#4f7cff'))
    .join('')
  const sourceText = ingest.bySource.map(s => `${s.source}=${s.n}`).join(' · ') || '无'
  const failedJobs = jobHealth.filter(j => j.status !== 'success')
  const jobRows = (failedJobs.length > 0
    ? failedJobs.map(j => `<tr>
        <td style="padding:4px 0;font-size:13px;color:#4a5568;">${j.jobType}</td>
        <td align="right"><span style="background:#fdeaea;color:#d64545;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;">✕ ${j.status}</span></td>
      </tr>`)
    : [`<tr><td style="padding:4px 0;font-size:13px;"><span style="background:#e8f7ee;color:#1e9e5a;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;">✓ 全部 ${jobHealth.length} 个任务正常</span></td></tr>`]
  ).join('')

  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f5f7fa;">
<div style="max-width:640px;margin:0 auto;padding:20px 12px;font-family:'PingFang SC','Microsoft YaHei','Helvetica Neue',Arial,sans-serif;">
  <!-- 头部 -->
  <div style="background:linear-gradient(135deg,#4f7cff 0%,#6a5cff 100%);border-radius:14px 14px 0 0;padding:22px 24px;">
    <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:1px;">攒点工具 · 数据日报</div>
    <div style="font-size:12px;color:rgba(255,255,255,0.85);margin-top:6px;">
      统计窗口：${data.windowStart} ~ ${fmt(data.generatedAt)}（北京时间）
    </div>
  </div>
  <!-- 指标带 -->
  <div style="background:#ffffff;border:1px solid #e8edf5;border-top:none;padding:8px 12px;margin-bottom:16px;">
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr>
        ${tile(String(health.total), '资源总数')}
        ${tile(health.rates.treeRate + '%', '建树率')}
        ${tile(health.rates.tmdbRate + '%', 'TMDB 匹配')}
        ${tile(health.rates.invalidRate + '%', '失效率', health.rates.invalidRate > 20 ? '#d64545' : '#1a2233')}
      </tr>
    </table>
  </div>

  <!-- 收录增量 -->
  <div style="${CARD}">
    <div style="${H}">📥 收录增量 <span style="${SUB}">新增 ${ingest.newTotal} 条 ｜ 来源：${sourceText}</span></div>
    ${ingest.newTotal > 0
      ? `<table width="100%" cellpadding="0" cellspacing="0">${platformBars}</table>`
      : `<div style="color:#7a8499;font-size:13px;">本窗口无新增收录</div>`}
  </div>

  <!-- 流水线产出 -->
  <div style="${CARD}">
    <div style="${H}">⚙️ 流水线产出</div>
    <table width="100%" cellpadding="0" cellspacing="0">
      ${sectionRow('新建文件树', String(pipeline.treesBuilt) + ' 个')}
      ${sectionRow('TMDB 刮削', String(pipeline.metaEnriched) + ' 条')}
      ${sectionRow('AI 审查通过', String(pipeline.reviewed.passed) + ' 条', '#1e9e5a')}
      ${sectionRow('AI 审查可疑（待人工）', String(pipeline.reviewed.suspicious) + ' 条', pipeline.reviewed.suspicious > 0 ? '#e6930c' : '#1a2233')}
      ${sectionRow('违法下架', String(pipeline.reviewed.offline_illegal) + ' 条', pipeline.reviewed.offline_illegal > 0 ? '#d64545' : '#1a2233')}
    </table>
  </div>

  <!-- 队列积压 -->
  <div style="${CARD}">
    <div style="${H}">📋 队列积压</div>
    <table width="100%" cellpadding="0" cellspacing="0">
      ${sectionRow('无树余量', String(backlog.noTree))}
      ${sectionRow('待审资源', String(backlog.aiReviewPending))}
      ${sectionRow('unbound（广告壳）', String(backlog.unbound), backlog.unbound > 1000 ? '#e6930c' : '#1a2233')}
      ${sectionRow('suspicious 待人工', String(backlog.suspiciousTotal), backlog.suspiciousTotal > 0 ? '#e6930c' : '#1a2233')}
    </table>
  </div>

  <!-- 缺口 -->
  <div style="${CARD}">
    <div style="${H}">🩺 健康缺口</div>
    <table width="100%" cellpadding="0" cellspacing="0">
      ${sectionRow('活链无树', String(health.gaps.liveNoTree))}
      ${sectionRow('TMDB 元数据缺失', String(health.gaps.tmdbMissing))}
      ${sectionRow('夸克缺 fid（影响在线播放）', String(health.gaps.quarkNoFid))}
    </table>
  </div>

  <!-- 任务健康 -->
  <div style="${CARD}">
    <div style="${H}">⏰ 定时任务健康 <span style="${SUB}">近 12 小时最近一轮</span></div>
    <table width="100%" cellpadding="0" cellspacing="0">${jobRows}</table>
  </div>

  <div style="text-align:center;padding:6px 0 14px;font-size:11px;color:#a0a8b8;">
    攒点工具 zandian · 本邮件由系统自动发送 ｜ ${fmt(data.generatedAt)}
  </div>
</div>
</body></html>`
}
