/**
 * 盘中事件关联分析节点（2026-11-10 实时性增强，用户拍板：只推高影响事件）
 *
 * 挂在全方向采集工作流（#42）新闻链路尾部：save_news 落库时产出「本轮新建新闻」清单
 * （upsertNews 的 newTitles，天然增量口径），本节点把新事件喂给 LLM 做关联分析——
 * 哪些事件与哪些板块/关注标的有关、利好利空、影响级别（high/medium/low）。
 * impact === 'high' 的事件立即发提醒邮件（复用 mail_report_config 通道）；
 * medium/low 只随返回值落 run step 供研判历史查证，不发邮件不打扰。
 * 事件按标题当日去重（cron_config `market_event_alerts:{tradeDate}`）。
 */
import type { NodeExecutor } from '../types'
import { NodeRunError, requireConfig } from '../types'
import { interpolateValue } from '../utils/template'
import { chat, ChatOptions } from '@/service/Llm/llmClient'
import { sendMail } from '@/service/Report/mailer'
import CronConfigRepository from '@/repository/CronConfigRepository'
import MarketService from '@/service/Market/MarketService'
import MarketRepository from '@/repository/MarketRepository'
import MarketQuoteDaily from '@/schema/market/MarketQuoteDaily'
import { Op } from 'sequelize'

const ALERTS_KEY_PREFIX = 'market_event_alerts:'

interface EventImpact {
  targets: string[]
  impact: 'high' | 'medium' | 'low'
  direction: '利好' | '利空' | '中性'
  analysis: string
  events: string[]
}

export const marketEventAnalysisNode: NodeExecutor = {
  type: 'marketEventAnalysis',
  name: '事件关联分析',
  icon: 'Sparkles',
  group: 'business',
  outputHint: '{ newCount, analyzed, highImpact, mailed }',
  configSchema: [
    {
      key: 'newsRef',
      label: '本轮新建新闻引用',
      type: 'text',
      required: true,
      placeholder: '{{save_news.newsNewTitles}}',
      help: '上游 marketSave 输出的 newsNewTitles（真·增量事件清单）'
    }
  ],
  async run(ctx) {
    requireConfig(ctx, ['newsRef'])
    const resolved = interpolateValue(String(ctx.config.newsRef), { scope: ctx.vars })
    const newTitles: string[] = Array.isArray(resolved)
      ? resolved.filter((t: unknown) => typeof t === 'string' && t.trim())
      : []
    if (!newTitles.length) {
      return { newCount: 0, analyzed: 0, highImpact: 0, mailed: false, impacts: [] }
    }

    // 关注标的清单（全局 watched）——LLM 关联映射的目标
    const sub = await new MarketService().getSubscription()
    const watchedText = sub.directions
      .flatMap(d => (d.symbols ?? []).filter(s => s?.watched).map(s => `${s.code} ${s.name ?? s.code}`))
      .join('、')
    const sectorLabels = sub.directions.map(d => d.label ?? d.key).join('、')

    // +8h 移位 Date 仅用于 getUTCHours/toISOString 读北京墙钟字符串（合法用法，勿改为直接持久化）
    const now = new Date(Date.now() + 8 * 3600 * 1000)
    const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`
    const dateStr = now.toISOString().slice(0, 10)

    const options: ChatOptions = {
      system:
        '你是 A 股市场的事件影响分析员。输入是盘中最新发生的新闻快讯清单与当前关注标的清单。\n' +
        '任务：判断每条事件与哪些板块/关注标的相关、利好利空、影响级别。\n' +
        '影响级别口径：high=可能显著改变当日/次日走势的重量级事件（重大政策、宏观数据超预期大幅偏离、权重公司重大公告、地缘突发）；' +
        'medium=板块级扰动；low=常规资讯。\n' +
        '只输出一个 JSON 对象：{"impacts":[{"targets":["板块名或标的代码"],"impact":"high|medium|low","direction":"利好|利空|中性","analysis":"一句话分析","events":["涉及的事件标题"]}]}。\n' +
        '无关紧要的事件归入 low 并合并。不要输出 JSON 以外的任何文字。',
      user:
        `当前关注标的：${watchedText || '（无）'}\n` +
        `系统追踪方向：${sectorLabels}\n` +
        `现在时间：${dateStr} ${hhmm}（盘中）\n` +
        `本轮新增新闻（${newTitles.length} 条）：\n${newTitles.map(t => `- ${t}`).join('\n')}\n` +
        '按 system 规则输出关联分析 JSON。'
    }

    let parsed: { impacts?: EventImpact[] }
    try {
      const result = await chatWithCensorshipRetry(options)
      parsed = JSON.parse(result.text)
    } catch (e) {
      throw new NodeRunError(`事件关联分析失败：${String((e as any)?.message ?? e).slice(0, 160)}`)
    }
    const impacts: EventImpact[] = Array.isArray(parsed.impacts) ? parsed.impacts : []

    // 落库（时间轴数据源）：targets 文本中出现的 6 位代码提取当日涨跌快照
    const latest = (await MarketQuoteDaily.findOne({
      where: { direction: 'pan_market' } as any,
      order: [['tradeDate', 'DESC']],
      attributes: ['tradeDate'],
      raw: true
    })) as any
    const tradeDate = latest ? String(latest.tradeDate).slice(0, 10) : dateStr
    const targetCodes = new Set<string>()
    for (const i of impacts) for (const t of i.targets ?? []) for (const c of String(t).match(/\d{6}/g) ?? []) targetCodes.add(c)
    const snapRows = targetCodes.size
      ? (await MarketQuoteDaily.findAll({
          where: { tradeDate, symbol: { [Op.in]: [...targetCodes] } } as any,
          attributes: ['symbol', 'symbolName', 'changePct'],
          raw: true
        })) as any[]
      : []
    const snapshotMap = new Map<string, { symbol: string; name: string; changePct: number | null }>()
    for (const r of snapRows) {
      if (!snapshotMap.has(String(r.symbol))) {
        snapshotMap.set(String(r.symbol), {
          symbol: String(r.symbol),
          name: String(r.symbolName ?? r.symbol),
          changePct: r.changePct === null || r.changePct === undefined ? null : Number(r.changePct)
        })
      }
    }
    // analyzedAt 直传 Sequelize（models 层 timezone '+08:00' 序列化为北京墙钟落库）。
    // ⚠️ 禁止手写 new Date(Date.now() + 8h)：叠加 ORM 时区即双移位（2026-11-10 实锤——
    // 真实 15:07 落成 23:09、16:02 溢出次日，致聚合桶与下钻明细对不上）。
    // 仅当 Date 只被 getUTCHours/toISOString 读字符串字段时可手写 +8h（见上方 now）。
    const analyzedAt = new Date()
    await new MarketRepository().saveEventImpacts(
      impacts.map(i => ({
        tradeDate,
        analyzedAt,
        impact: String(i.impact ?? 'low'),
        direction: String(i.direction ?? '中性'),
        targets: i.targets ?? [],
        events: i.events ?? [],
        targetsSnapshot: [...snapshotMap.values()],
        analysis: i.analysis ?? null,
        sourceRunId: ctx.runId ?? null
      }))
    )

    // 当日已推送事件去重（同标题不重复推送）
    const repo = new CronConfigRepository()
    const dedupKey = ALERTS_KEY_PREFIX + dateStr
    const pushed = new Set<string>((await repo.getJson<string[]>(dedupKey, [])) ?? [])

    const highImpacts = impacts.filter(i => i.impact === 'high')
    const freshHigh = highImpacts.filter(i => !i.events.every(t => pushed.has(t)))
    let mailed = false
    if (freshHigh.length) {
      const rowsHtml = freshHigh
        .map(i => {
          const color = i.direction === '利好' ? '#f5222d' : i.direction === '利空' ? '#52c41a' : '#8c8c8c'
          return `<tr><td style="padding:6px 10px;color:${color};font-weight:bold">${i.direction}</td>` +
            `<td style="padding:6px 10px">${(i.targets ?? []).join('、')}</td>` +
            `<td style="padding:6px 10px">${i.analysis}</td>` +
            `<td style="padding:6px 10px;color:#666">${(i.events ?? []).join('<br/>')}</td></tr>`
        })
        .join('')
      const html =
        `<p>盘中检测到 <b>${freshHigh.length}</b> 项高影响事件（${dateStr} ${hhmm}）：</p>` +
        `<table border="1" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-color:#ddd">` +
        `<tr style="background:#f5f5f5"><th style="padding:6px 10px">方向</th><th style="padding:6px 10px">关联板块/标的</th><th style="padding:6px 10px">分析</th><th style="padding:6px 10px">事件</th></tr>` +
        rowsHtml +
        `</table><p style="color:#999;font-size:12px">由 LLM 依据盘中实时快讯判定，仅供参考，不构成投资建议。</p>`
      await sendMail({ subject: `盘中事件提醒（${dateStr} ${hhmm}，高影响 ${freshHigh.length} 项）`, html })
      mailed = true
      for (const i of freshHigh) for (const t of i.events ?? []) pushed.add(t)
      await repo.setJson(dedupKey, [...pushed], `事件提醒去重 ${dateStr}`)
    }

    return {
      newCount: newTitles.length,
      analyzed: impacts.length,
      highImpact: highImpacts.length,
      mailed,
      impacts
    }
  }
}

/** chat 包装：HTTP 451 censorship_blocked（输出侧采样拦截，时拦时不拦）等 2s 重试一次（聚合研判节点复用） */
export async function chatWithCensorshipRetry(options: ChatOptions) {
  try {
    return await chat(options)
  } catch (e) {
    if (!/451|censorship_blocked/i.test(String((e as any)?.message ?? e))) throw e
    await new Promise(resolve => setTimeout(resolve, 2000))
    return chat(options)
  }
}
