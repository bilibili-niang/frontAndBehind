/**
 * Share 提取码找回 Service
 *
 * 管理端手动触发（资源管理页多选资源 → 传 id 数组），对「分享活着但缺提取码」的
 * 网盘资源逐条执行：空码诊断 → 反搜收录页配对候选码（passcodeRecovery）→
 * 平台 verify 实证（百度 verifyBaiduPasscode / 夸克 verifyQuarkPasscode）→
 * 实证通过才回填 share.extractCode（仅更新仍无码的行）。
 *
 * 异步任务模型（对齐 ShareLinkCheckService）：startJob 立即返回 jobId，
 * 逐条进度经 WS 实时推送（share:passcode-recovery:{jobId}:progress / :finished），
 * 全局同时只允许一个找回任务，重复触发复用同一 jobId。
 *
 * 单条耗时上限约 1~2 分钟（UAPI 聚合搜索 fetch_full 实测 6~20s/次，最多 3 个搜索词），
 * 因此必须异步；UAPI 429 限额直接熔断终止任务（已完成条目不回滚）。
 */

import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import type { RecoveryPageRecord } from '@/schema/share/Share'
import { BusinessError } from '@behind/utils'
import { RateLimitError } from '@/utils/httpFetch'
import { info as logInfo, error as logError } from '@/config/log4j'
import { createSharePasscodeRecoveryEventKey } from '@/realtime/eventKey'
import { SequentialItemJob, type JobState } from '../shared/SequentialItemJob'
import { providerRegistry } from '@/service/PanCrawl/search/providerRegistry'
import type { SearchResult } from '@/service/PanCrawl/search/types'
import { searchPasscodeCandidates, type RecoveryPlatform } from '../LinkCheck/passcodeRecovery'
import { verifyQuarkPasscode } from '../LinkCheck/platformProbers/quarkProber'
import { verifyBaiduPasscode } from '../LinkCheck/platformProbers/baiduProber'

export interface StartPasscodeRecoveryInput {
  /** 目标资源 ID 列表（管理端多选传入），最多 20 条 */
  ids: string[]
  /** 触发人（0925 消息盒子：开始/结束回执投递目标） */
  userId?: string
}

/** 单条找回结论（outcome 见 PasscodeRecoveryItemResult） */
export interface PasscodeRecoveryItemResult {
  id: string
  title: string
  platform: string
  url: string
  /**
   * recovered=找回并回填 / has-code=本就有码 / no-code-needed=诊断免码 /
   * link-invalid=分享失效 / unsupported=平台不支持 / no-candidate=反搜无候选码 /
   * verify-failed=有候选码但都验证失败 / error=诊断或搜索异常
   */
  outcome: 'recovered' | 'has-code' | 'no-code-needed' | 'link-invalid' | 'unsupported' | 'no-candidate' | 'verify-failed' | 'error'
  /** outcome=recovered 时为找回并已回填的提取码 */
  code: string | null
  /** 结论说明（诊断/验证信息，供前端与排查展示） */
  message: string
  /** 命中的候选码与验证结论（recovered/verify-failed 时有值） */
  candidates?: Array<{ code: string; ok: boolean; message: string }>
  elapsedMs: number
}

export interface PasscodeRecoverySummary {
  total: number
  recovered: number
  skipped: number
  failed: number
  items: PasscodeRecoveryItemResult[]
}

/** startJob 同步返回给前端的任务凭据（进度走 WS） */
export interface PasscodeRecoveryJobStart {
  /** 空 jobId = 目标集中没有可处理的条目，不会启动任务 */
  jobId: string
  total: number
  /** true = 已有任务在跑，复用了该 jobId */
  reused: boolean
}

/** share:passcode-recovery:{jobId}:progress 事件负载 */
export interface PasscodeRecoveryProgressPayload {
  jobId: string
  current: number
  total: number
  item: PasscodeRecoveryItemResult
  summary: { recovered: number; skipped: number; failed: number }
}

/** 任务内部状态 */
interface PasscodeRecoveryJobState extends JobState {
  recovered: number
  skipped: number
  failed: number
  items: PasscodeRecoveryItemResult[]
}

const HARD_LIMIT = 20
/** 条目间隔：UAPI 搜索 + 平台 verify 的防风控底线 */
const REQUEST_INTERVAL_MS = 1500
/** UAPI 聚合接口 500 瞬时波动重试（2026-09-08 实测忽 500 忽 200） */
const SEARCH_RETRY_TIMES = 3
/** FR-2 recoveryPages 上限：按任务分组保留最近 N 次（防数组无限膨胀） */
const RECOVERY_PAGES_MAX_TASKS = 5

/** 支持找回的平台 → 空码诊断/候选码验证函数 */
const VERIFY_BY_PLATFORM: Record<RecoveryPlatform, (url: string, passcode: string) => Promise<{ ok: boolean; kind: string; message: string }>> = {
  BAIDU: (url, passcode) => verifyBaiduPasscode(url, passcode),
  QUARK: (url, passcode) => verifyQuarkPasscode(url, passcode)
}

export default class SharePasscodeRecoveryService extends SequentialItemJob<PasscodeRecoveryJobState> {
  private shareRepo = new ShareRepository()

  protected readonly logTag = '[PasscodeRecovery]'
  protected readonly eventKey = createSharePasscodeRecoveryEventKey
  protected readonly intervalMs = REQUEST_INTERVAL_MS

  protected initState(total: number): Omit<PasscodeRecoveryJobState, 'jobId' | 'status'> {
    return { total, done: 0, recovered: 0, skipped: 0, failed: 0, items: [] }
  }

  protected finishedPayload(state: PasscodeRecoveryJobState): Record<string, unknown> {
    // PasscodeRecoverySummary 为 interface（无 index signature），事件负载按宽类型发布
    return this.buildSummary(state) as unknown as Record<string, unknown>
  }

  /** 消息盒子弹要（0925）：有找回=success，全跳过/有失败=warning，异常中断=error */
  protected finishedMessage(state: PasscodeRecoveryJobState) {
    const summary = this.buildSummary(state)
    const text = `共 ${summary.total} 条：找回 ${summary.recovered} / 跳过 ${summary.skipped} / 失败 ${summary.failed}`
    if (state.errorMessage) {
      return { level: 'error' as const, title: '提取码找回任务异常中断', content: `${text}；中断原因：${state.errorMessage}` }
    }
    const level = summary.recovered > 0 ? ('success' as const) : ('warning' as const)
    return { level, title: `提取码找回完成（${summary.total} 条）`, content: text }
  }

  /**
   * 启动异步找回任务：立即返回 jobId，不阻塞 HTTP 请求。
   * 逐条进度经 WS 推送 share:passcode-recovery:{jobId}:progress，
   * 结束推送 :finished（负载为完整 PasscodeRecoverySummary）。
   */
  async startJob(input: StartPasscodeRecoveryInput): Promise<PasscodeRecoveryJobStart> {
    if (this.isRunning()) return this.onConflictRunning() as PasscodeRecoveryJobStart
    if (!input.ids?.length) {
      throw new BusinessError('请先选择要找回提取码的资源', 400)
    }
    if (input.ids.length > HARD_LIMIT) {
      throw new BusinessError(`单次最多找回 ${HARD_LIMIT} 条（每条需多次搜索第三方页面，耗时长），请减少选中数量`, 400)
    }
    // 搜索实现提前构建：provider 未配置时在触发阶段就 HTTP 400 直报，不吞进任务
    const search = this.buildSearch()

    const rows = await this.resolveTargets([...new Set(input.ids)])
    // 空任务不启动：瞬时结束的 finished 事件会在前端订阅前发布（事件总线无重放），前端会收不到
    if (rows.length === 0) {
      return { jobId: '', total: 0, reused: false }
    }
    const job = this.startLocked(
      rows.length,
      input.userId ? { userId: input.userId, type: 'passcode-recovery', label: '提取码找回' } : undefined
    )

    logInfo(`${this.logTag} 任务启动 jobId=${job.jobId} 共 ${rows.length} 条`)
    this.guard(job, () => this.runJob(job, rows, search))

    return { jobId: job.jobId, total: job.total, reused: false }
  }

  /** 逐条串行找回 + 写回 + 推送进度（条目间隔 REQUEST_INTERVAL_MS 防风控） */
  private async runJob(job: PasscodeRecoveryJobState, rows: Array<{ id: string; title: string; platform: string; url: string; searchQuery: string | null; extractCode: string | null }>, search: (query: string) => Promise<SearchResult[]>) {
    for (const [index, row] of rows.entries()) {
      const startedAt = Date.now()
      let item: PasscodeRecoveryItemResult
      try {
        item = await this.processItem(job.jobId, row, search)
      } catch (err: any) {
        // UAPI 限额熔断：终止整个任务（当日额度已尽，继续只会全部 no-candidate）
        const message = String(err?.message || err)
        const aborted = err instanceof RateLimitError
        item = {
          id: row.id, title: row.title, platform: row.platform, url: row.url,
          outcome: 'error', code: null,
          message: aborted ? `搜索限额已用尽，任务熔断：${message}` : `处理异常：${message}`.slice(0, 200),
          elapsedMs: Date.now() - startedAt
        }
        this.pushProgress(job, item)
        if (aborted) break
        continue
      }

      this.pushProgress(job, item)
      if (index < rows.length - 1) {
        await new Promise(r => setTimeout(r, REQUEST_INTERVAL_MS))
      }
    }

    const summary = this.buildSummary(job)
    logInfo(`${this.logTag} 任务完成: 找回 ${summary.recovered} / 跳过 ${summary.skipped} / 失败 ${summary.failed}，共 ${summary.total}`)
    await this.publishFinished(job)
  }

  /** 单条找回：诊断 → 反搜配对 → 平台实证 → 守卫回填 */
  private async processItem(
    jobId: string,
    row: { id: string; title: string; platform: string; url: string; searchQuery: string | null; extractCode: string | null },
    search: (query: string) => Promise<SearchResult[]>
  ): Promise<PasscodeRecoveryItemResult> {
    const startedAt = Date.now()
    const base = { id: row.id, title: row.title, platform: row.platform, url: row.url }
    const done = (outcome: PasscodeRecoveryItemResult['outcome'], code: string | null, message: string, candidates?: PasscodeRecoveryItemResult['candidates']): PasscodeRecoveryItemResult => {
      if (outcome === 'recovered') {
        logInfo(`[PasscodeRecovery] [${row.id}] "${row.title}" 找回提取码 ${code}`)
      } else {
        logInfo(`[PasscodeRecovery] [${row.id}] "${row.title}" ${outcome}: ${message}`)
      }
      return { ...base, outcome, code, message, ...(candidates ? { candidates } : {}), elapsedMs: Date.now() - startedAt }
    }

    const platform = row.platform as RecoveryPlatform
    const verify = VERIFY_BY_PLATFORM[platform]
    if (!verify) {
      return done('unsupported', null, `平台 ${row.platform} 暂不支持提码找回（仅百度/夸克）`)
    }
    if (row.extractCode) {
      return done('has-code', null, '资源已有提取码，无需找回')
    }

    // ① 空码诊断：need-code 才值得找码；ok=分享本身免码（无树另有原因）；invalid=失效
    const diag = await verify(row.url, '')
    if (diag.kind === 'ok') return done('no-code-needed', null, '诊断：分享无需提取码（无文件树是其他原因）')
    if (diag.kind === 'invalid') return done('link-invalid', null, `诊断：${diag.message}`)
    if (diag.kind === 'error') return done('error', null, `诊断异常：${diag.message}`)

    // ② 反搜收录页配对候选码（标题线优先，命中即停）
    const found = await searchPasscodeCandidates(
      platform,
      { url: row.url, title: row.title, searchQuery: row.searchQuery },
      { search }
    )
    const checkedAt = new Date().toISOString()

    // FR-2 命中页沉淀：有命中页按页记录，未命中写 outcome 摘要；旁路写库失败不阻断主流程
    const persistPages = (outcome: string, candidateResults: Array<{ code: string; ok: boolean; message: string }>) => {
      const pages = found.hitPages.length
        ? found.hitPages
        : [{ pageUrl: '', pageTitle: '', matchedUrl: '', code: '' }]
      const records: RecoveryPageRecord[] = pages.map(p => ({
        jobId,
        pageUrl: p.pageUrl,
        pageTitle: p.pageTitle,
        matchedUrl: p.matchedUrl,
        candidates: candidateResults,
        outcome,
        checkedAt
      }))
      return this.saveRecoveryPages(row.id, records).catch(() => {})
    }

    if (found.candidates.length === 0) {
      await persistPages(found.outcome, [])
      return done('no-candidate', null, `反搜无候选码（${found.outcome === 'no-index-page' ? '未命中收录页' : '收录页未配到码'}）`)
    }

    // ③ 逐候选平台实证，errno/code=0 才算找回（候选间间隔防风控）
    const candidates: Array<{ code: string; ok: boolean; message: string }> = []
    for (const [i, code] of found.candidates.entries()) {
      if (i > 0) await new Promise(r => setTimeout(r, REQUEST_INTERVAL_MS))
      const v = await verify(row.url, code)
      candidates.push({ code, ok: v.ok, message: v.message })
      if (v.ok) {
        // ④ 守卫回填：只更新仍无码的行（防并发窗口内被其他流程先写入）
        const affected = await this.shareRepo.updateWhere(
          { extractCode: code },
          { id: row.id, deletedAt: null, [Op.or]: [{ extractCode: null }, { extractCode: '' }] }
        ).catch(() => 0)
        if (affected <= 0) {
          await persistPages('recovered', candidates)
          return done('has-code', null, '资源在处理期间已有提取码，未覆盖', candidates)
        }
        await persistPages('recovered', candidates)
        return done('recovered', code, `找回提取码 ${code}（已实证）`, candidates)
      }
    }
    await persistPages('verify-failed', candidates)
    return done('verify-failed', null, `候选码 ${found.candidates.length} 个全部验证失败`, candidates)
  }

  /**
   * FR-2 命中页沉淀写库：追加 recoveryPages，按 jobId 分组保留最近 5 次任务，
   * 旁路容错——失败仅记日志不阻断找回主流程（对齐 fileTree 探测的降级哲学）
   */
  private async saveRecoveryPages(shareId: string, records: RecoveryPageRecord[]) {
    if (!records.length) return
    try {
      const row: any = await this.shareRepo.findById(shareId)
      const existing: RecoveryPageRecord[] = Array.isArray(row?.recoveryPages) ? row.recoveryPages : []
      const groups = new Map<string, RecoveryPageRecord[]>()
      for (const r of [...existing, ...records]) {
        const list = groups.get(r.jobId) || []
        list.push(r)
        groups.set(r.jobId, list)
      }
      const latest = [...groups.entries()]
        .slice(-RECOVERY_PAGES_MAX_TASKS)
        .flatMap(([, v]) => v)
      await this.shareRepo.updateWhere({ recoveryPages: latest }, { id: shareId })
    } catch (e: any) {
      logError(`[PasscodeRecovery] recoveryPages 写入失败（旁路不阻断）id=${shareId}: ${e?.message}`)
    }
  }

  /** 进度推送 + 任务计数 */
  private pushProgress(job: PasscodeRecoveryJobState, item: PasscodeRecoveryItemResult) {
    job.items.push(item)
    job.done += 1
    if (item.outcome === 'recovered') job.recovered += 1
    else if (['has-code', 'no-code-needed', 'link-invalid', 'unsupported', 'no-candidate'].includes(item.outcome)) job.skipped += 1
    else job.failed += 1

    void this.publishProgress(job, {
      jobId: job.jobId,
      current: job.done,
      total: job.total,
      item,
      summary: { recovered: job.recovered, skipped: job.skipped, failed: job.failed }
    })
  }

  private buildSummary(job: PasscodeRecoveryJobState): PasscodeRecoverySummary {
    return {
      total: job.items.length,
      recovered: job.recovered,
      skipped: job.skipped,
      failed: job.failed,
      items: job.items
    }
  }

  /** 解析处理目标：管理端多选的未软删行（失效/有码的条目由 processItem 逐条判定跳过） */
  private async resolveTargets(ids: string[]) {
    const rows = await this.shareRepo.findWhereIn(ids)
    return rows.map((r: any) => ({
      id: r.id,
      title: r.title,
      platform: r.platform,
      url: r.url,
      searchQuery: r.searchQuery ?? null,
      extractCode: (r.extractCode || '').trim() || null
    }))
  }

  /** 默认搜索 provider 注入 + 500 瞬时波动重试（RateLimitError 透传触发任务熔断） */
  private buildSearch(): (query: string) => Promise<SearchResult[]> {
    const item = providerRegistry.getDefault()
    if (!item) {
      throw new BusinessError('没有可用的搜索 provider，请先在网盘爬取配置中启用', 400)
    }
    const provider = item.provider
    return async (query: string) => {
      for (let attempt = 1; ; attempt++) {
        try {
          return (await provider.search(query, 1)).results
        } catch (e: any) {
          if (e instanceof RateLimitError) throw e
          const retriable = attempt < SEARCH_RETRY_TIMES && /HTTP 5\d\d/.test(String(e?.message))
          if (!retriable) throw e
          logInfo(`[PasscodeRecovery] UAPI ${e?.message}，第 ${attempt}/${SEARCH_RETRY_TIMES} 次重试`)
          await new Promise(r => setTimeout(r, 3000))
        }
      }
    }
  }
}

export const sharePasscodeRecoveryService = new SharePasscodeRecoveryService()
