/**
 * Report/mailer 单元测试（方案 §5 svc 矩阵：邮件日报纯组装逻辑）
 *
 * 覆盖：
 *   ① fmtReportTime：ISO → 北京时间墙钟（与库内 timezone '+08:00' 同口径）
 *   ② renderReportText：健康度/增量/流水线/积压四段落拼装 + 任务健康「全部正常/异常行」双分支
 *   ③ loadMailConfig：完整配置返回 / 缺必填项 BusinessError fail fast
 *   ④ sendMail 前置校验：收件人空数组拒绝 / 内容（html/text 双空）拒绝（均不触达 nodemailer）
 * 手法：CronConfigRepository.prototype.getJson 就地补丁（mailer 每次 new 实例走原型链）；
 *       renderReportText 源文件自声明「纯函数，无 ORM 依赖——单测可直接 import」。
 *       SMTP 真实发送不测（无 nodemailer 假件注入面，且属外呼红线）——见任务报告未覆盖清单。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ReportMailer.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { fmtReportTime } from '../../../../apps/crossPlatformBackend/src/service/Report/reportFormat'
import { renderReportText } from '../../../../apps/crossPlatformBackend/src/service/Report/renderReportText'
import type { ReportData } from '../../../../apps/crossPlatformBackend/src/service/Report/renderReportText'
import { loadMailConfig, sendMail, type MailReportConfig } from '../../../../apps/crossPlatformBackend/src/service/Report/mailer'
import CronConfigRepository from '../../../../apps/crossPlatformBackend/src/repository/CronConfigRepository'
import { BusinessError } from '@behind/utils'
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

/** 完整 ReportData 假件（对齐 MailReportService.collectReport 输出形状） */
function buildReportData(overrides: Partial<ReportData> = {}): ReportData {
  return {
    generatedAt: '2026-11-06T08:00:00.000Z',
    windowStart: '2026-11-05 16:00:00',
    health: {
      total: 120,
      valid: 114,
      rates: { invalidRate: 5, treeRate: 80, tmdbRate: 60, extractRate: 90 },
      gaps: { liveNoTree: 20, tmdbMissing: 45, quarkNoFid: 3 }
    },
    ingest: {
      newTotal: 14,
      byPlatform: [
        { platform: 'QUARK', n: 10 },
        { platform: 'ALIYUN', n: 4 }
      ],
      bySource: [{ source: 'telegram', n: 14 }]
    },
    pipeline: {
      treesBuilt: 12,
      metaEnriched: 8,
      reviewed: { passed: 6, suspicious: 1, offline_illegal: 1 }
    },
    backlog: { noTree: 20, aiReviewPending: 7, unbound: 2, suspiciousTotal: 3 },
    jobHealth: [
      { name: 'shareHealth', status: 'success', lastRunAt: '2026-11-06 15:00' },
      { name: 'dataClean', status: 'success', lastRunAt: '2026-11-06 14:00' }
    ],
    ...overrides
  }
}

test('① fmtReportTime：UTC ISO 转北京时间墙钟（+08:00，24 小时制）', () => {
  const formatted = fmtReportTime('2026-11-06T08:30:00Z')
  assert.match(formatted, /^2026[/-]11[/-]6 16:30:00$/, `实际输出：${formatted}`)
})

test('② renderReportText：四段落拼装与关键数值行', () => {
  const text = renderReportText(buildReportData())
  assert.match(text, /攒点工具 · 数据日报（统计窗口：2026-11-05 16:00:00 ~ 2026[/-]11[/-]6 16:00:00 北京时间）/)
  assert.match(text, /资源总数 120 ｜ 活链 114 ｜ 失效率 5%/)
  assert.match(text, /建树率 80% ｜ TMDB 匹配率 60% ｜ 提码率 90%/)
  assert.match(text, /缺口：活链无树 20 ｜ TMDB 缺失 45 ｜ 夸克缺 fid 3/)
  assert.match(text, /新增资源 14 条/)
  assert.match(text, /· QUARK: 10/)
  assert.match(text, /来源分布: TG频道监听=14/, 'shareSourceLabel 人读标签映射')
  assert.match(text, /建树 12 ｜ TMDB 刮削 8/)
  assert.match(text, /AI 审查: passed=6 suspicious=1 下架=1/)
  assert.match(text, /无树余量 20 ｜ 待审 7/)
})

test('③ renderReportText：任务全部正常 →「全部正常」分支', () => {
  const text = renderReportText(buildReportData())
  assert.match(text, /全部正常/)
  assert.match(text, /（共 2 个任务）/)
  assert.doesNotMatch(text, /✕/)
})

test('④ renderReportText：异常任务逐行列出（success/running 不显示）', () => {
  const text = renderReportText(
    buildReportData({
      jobHealth: [
        { name: 'shareHealth', status: 'success', lastRunAt: '2026-11-06 15:00' },
        { name: 'panCrawl', status: 'failed', lastRunAt: '2026-11-06 15:30' },
        { name: 'newsPull', status: 'running', lastRunAt: '2026-11-06 15:31' }
      ]
    })
  )
  assert.match(text, /✕ panCrawl: failed @ 2026-11-06 15:30/)
  assert.doesNotMatch(text, /全部正常/)
  assert.doesNotMatch(text, /✕ shareHealth/, 'success 任务不进异常清单')
  assert.doesNotMatch(text, /✕ newsPull/, 'running 是进行中不是异常')
  assert.match(text, /（共 3 个任务）/)
})

test('④b renderReportText：never（从未跑过）要点名', () => {
  const text = renderReportText(
    buildReportData({
      jobHealth: [{ name: 'newTask', status: 'never', lastRunAt: '—' }]
    })
  )
  assert.match(text, /✕ newTask: never @ —/)
  assert.doesNotMatch(text, /全部正常/)
})

test('⑤ loadMailConfig：完整配置原样返回', async () => {
  const p = patcher()
  const cfg: MailReportConfig = {
    smtpHost: 'smtp.example.com',
    smtpPort: 465,
    smtpUser: 'u@example.com',
    smtpPass: 'pass',
    from: '日报 <u@example.com>',
    to: ['a@x.com']
  }
  p.add(CronConfigRepository.prototype as any, 'getJson', async () => cfg)
  try {
    assert.equal(await loadMailConfig(), cfg)
  } finally {
    p.restore()
  }
})

test('⑥ loadMailConfig：缺失任一必填项抛 BusinessError（不静默跳过）', async () => {
  const p = patcher()
  const invalids: unknown[] = [
    null,
    { smtpHost: '', smtpUser: 'u', smtpPass: 'p', to: ['a@x.com'] },
    { smtpHost: 'h', smtpUser: '', smtpPass: 'p', to: ['a@x.com'] },
    { smtpHost: 'h', smtpUser: 'u', smtpPass: '', to: ['a@x.com'] },
    { smtpHost: 'h', smtpUser: 'u', smtpPass: 'p', to: [] },
    { smtpHost: 'h', smtpUser: 'u', smtpPass: 'p' }
  ]
  p.add(CronConfigRepository.prototype as any, 'getJson', async () => invalids.shift())
  try {
    for (let i = 0; i < 6; i++) {
      await assert.rejects(
        () => loadMailConfig(),
        (err: any) => {
          assert.ok(err instanceof BusinessError, `第 ${i} 组应抛 BusinessError`)
          assert.match(err.message, /mail_report_config 未配置完整/)
          return true
        }
      )
    }
  } finally {
    p.restore()
  }
})

test('⑦ sendMail：内容双空拒绝（校验先于 nodemailer 加载）', async () => {
  const p = patcher()
  p.add(CronConfigRepository.prototype as any, 'getJson', async () => ({
    smtpHost: 'smtp.example.com', smtpPort: 465, smtpUser: 'u@example.com', smtpPass: 'p', to: ['a@x.com']
  }))
  try {
    await assert.rejects(
      () => sendMail({ subject: '日报' }),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.match(err.message, /邮件内容为空/)
        return true
      }
    )
  } finally {
    p.restore()
  }
})

test('⑧ sendMail：显式空收件人数组拒绝', async () => {
  const p = patcher()
  p.add(CronConfigRepository.prototype as any, 'getJson', async () => ({
    smtpHost: 'smtp.example.com', smtpPort: 465, smtpUser: 'u@example.com', smtpPass: 'p', to: ['a@x.com']
  }))
  try {
    await assert.rejects(
      () => sendMail({ to: [], subject: '日报', text: 'x' }),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.match(err.message, /邮件收件人为空/)
        return true
      }
    )
  } finally {
    p.restore()
  }
})
