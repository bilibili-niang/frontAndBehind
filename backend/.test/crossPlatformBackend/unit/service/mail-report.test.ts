import test from 'node:test'
import assert from 'node:assert/strict'
import { renderReportText } from '@/service/Report/renderReportText'
import type { ReportData } from '@/service/Report/renderReportText'

const sample: ReportData = {
  generatedAt: '2026-10-13T09:00:00.000Z',
  windowStart: '2026-10-12 21:00:00',
  health: {
    total: 36920,
    valid: 31000,
    rates: { invalidRate: 15.5, treeRate: 76.8, tmdbRate: 78.6, extractRate: 60.1 },
    gaps: { liveNoTree: 3, tmdbMissing: 100, quarkNoFid: 5 }
  },
  ingest: {
    newTotal: 12,
    byPlatform: [{ platform: 'QUARK', n: 8 }, { platform: 'ALIYUN', n: 4 }],
    bySource: [{ source: 'telegram', n: 12 }]
  },
  pipeline: {
    treesBuilt: 10,
    reviewed: { passed: 11, suspicious: 1, offline_illegal: 0 },
    metaEnriched: 9
  },
  backlog: { noTree: 2, aiReviewPending: 13, unbound: 5872, suspiciousTotal: 436 },
  jobHealth: [
    { jobType: 'telegramChannel', status: 'success', startedAt: '2026-10-13 09:01' },
    { jobType: 'seoPush', status: 'failed', startedAt: '2026-10-13 09:00' }
  ]
}

test('renderReportText：包含健康度/收录/积压/任务失败点名', () => {
  const text = renderReportText(sample)
  assert.ok(text.includes('资源总数 36920'))
  assert.ok(text.includes('建树率 76.8%'))
  assert.ok(text.includes('新增资源 12 条'))
  assert.ok(text.includes('QUARK: 8'))
  assert.ok(text.includes('telegram=12'))
  assert.ok(text.includes('unbound(广告壳) 5872'))
  assert.ok(text.includes('✕ seoPush: failed'), '失败任务应被点名')
})

test('renderReportText：全部正常时不点名', () => {
  const ok = { ...sample, jobHealth: [{ jobType: 'a', status: 'success', startedAt: 'x' }] }
  const text = renderReportText(ok)
  assert.ok(text.includes('全部正常'))
  assert.ok(!text.includes('✕'))
})

test('renderReportHtml：指标卡/条形/失败徽章齐全', async () => {
  const { renderReportHtml } = await import('@/service/Report/renderReportHtml')
  const html = renderReportHtml(sample)
  assert.ok(html.includes('资源总数'))
  assert.ok(html.includes('建树率'))
  assert.ok(html.includes('width:'), '分布条应有宽度样式')
  assert.ok(html.includes('seoPush') && html.includes('✕ failed'), '失败任务应有红色徽章')
  assert.ok(html.includes('unbound（广告壳）'))
})
