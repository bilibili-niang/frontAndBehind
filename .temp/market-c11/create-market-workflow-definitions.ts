/**
 * 市场情报研判工作流定义创建脚本（C.11，2026-11-09）
 *
 * 幂等可重跑：
 *  1) workflow_definition 按 name 查重，已存在跳过创建；
 *  2) cron_job 两行「市场情报研判触发-科技/国债红利低波（内置）」回填 definitionId 并 enabled=true；
 *  3) 订阅 KV（cron_config: market_subscription）仅当方向 quoteSources/newsSources 为空时补默认源配置。
 *
 * 跑法（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm exec dotenv -e .env.development -- pnpm exec tsx "Z:/frontAndBehind/.temp/market-c11/create-market-workflow-definitions.ts"
 */
import seq from '@/config/db'
import WorkflowDefinition from '@/schema/workflow/WorkflowDefinition'
import CronJob from '@/schema/cron/CronJob'
import { workflowService } from '@/service/Workflow/WorkflowService'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { MARKET_SUBSCRIPTION_KEY, DEFAULT_SUBSCRIPTION } from '@/service/Market/MarketService'

const SYSTEM_PROMPT = [
  '你是小资金（单笔几百到几千元）的谨慎投资助理，负责每日盘面研判。',
  '硬规则：',
  '1. 默认观望（hold）；没有明确强信号不买入，小额低频。',
  '2. action 只能是 buy / reduce / hold；conviction 只能是 high / medium / low。',
  '3. amountSuggestion 只允许 500 / 1000 / 2000 / 3000 之一；hold 时为 null。',
  '4. 对「关注标的」逐个给出结论：watchedFocus 数组，每项 {"symbol","name","conclusion"}。',
  '5. 红涨绿跌（A股口径）：changePct 为正即上涨。',
  '6. 只输出一个 JSON 对象，字段：action, amountSuggestion, conviction, watchedFocus, reasons, riskNotes, html。',
  '   html 是邮件正文（简短 HTML，含免责声明：本内容仅供参考，不构成投资建议）。',
  '不要输出 JSON 以外的任何文字。'
].join('\n')

interface SourceSpec {
  quoteSources: Array<Record<string, any>>
  newsSources: Array<Record<string, any>>
  watched: Array<{ code: string; name: string }>
  benchmarkName: string
}

const DIRECTION_SPECS: Record<string, { label: string; spec: SourceSpec }> = {
  tech: {
    label: '科技',
    spec: {
      quoteSources: [
        { source: 'eastmoney', secids: ['1.000688', '1.588000', '1.513100'] },
        { source: 'tencent', codes: ['sh000688', 'sh588000', 'sh513100'] },
        { source: 'sina', codes: ['sh000688', 'sh588000', 'sh513100'] }
      ],
      newsSources: [{ source: 'cls' }, { source: 'wallstreetcn' }, { source: 'jin10' }, { source: 'sina7x24' }],
      watched: [
        { code: '588000', name: '科创50ETF' },
        { code: '513100', name: '纳指ETF' }
      ],
      benchmarkName: '科创50指数（1.000688）'
    }
  },
  bond_dividend_lowvol: {
    label: '国债&红利低波',
    spec: {
      quoteSources: [
        { source: 'eastmoney', secids: ['2.H30269', '1.512890', '1.511260'] },
        { source: 'tencent', codes: ['sh512890', 'sh511260'] },
        { source: 'sina', codes: ['sh512890', 'sh511260'] }
      ],
      newsSources: [{ source: 'cls' }, { source: 'wallstreetcn' }, { source: 'sina7x24' }],
      watched: [
        { code: '512890', name: '红利低波ETF' },
        { code: '511260', name: '十年国债ETF' }
      ],
      benchmarkName: '红利低波指数（2.H30269）'
    }
  }
}

const buildGraph = (directionKey: string, label: string, spec: SourceSpec) => {
  const nodes = [
    { id: 'start', type: 'start', name: '开始', position: { x: 0, y: 0 }, config: {} },
    {
      id: 'pull',
      type: 'marketPull',
      name: '行情全源并采',
      position: { x: 220, y: 0 },
      config: { direction: directionKey, sources: JSON.stringify(spec.quoteSources), concurrency: 3 }
    },
    {
      id: 'news',
      type: 'newsPull',
      name: '新闻多源并采',
      position: { x: 440, y: 0 },
      config: { direction: directionKey, sources: JSON.stringify(spec.newsSources), limit: 40 }
    },
    {
      id: 'llm',
      type: 'llm',
      name: '盘面研判',
      position: { x: 660, y: 0 },
      config: {
        provider: 'glm',
        outputFormat: 'json',
        system: SYSTEM_PROMPT,
        user: [
          `方向：${label}（命中基准：${spec.benchmarkName}）。`,
          `关注标的（watched，逐个给结论）：${spec.watched.map(w => `${w.code} ${w.name}`).join('、')}。`,
          '行情快照（多源，red=涨）：',
          '{{pull.quotes}}',
          '新闻流（多源，multiSourceConfirmed=true 的条目权重更高）：',
          '{{news.news}}',
          '按 system 规则输出研判 JSON。'
        ].join('\n')
      }
    },
    {
      id: 'save',
      type: 'marketSave',
      name: '研判落库',
      position: { x: 880, y: 0 },
      config: {
        direction: directionKey,
        slot: '',
        quotesRef: '{{pull.quotes}}',
        newsRef: '{{news.news}}',
        outlookRef: '{{llm.json}}'
      }
    },
    { id: 'output', type: 'output', name: '结束', position: { x: 1100, y: 0 }, config: {} }
  ]
  const edges = [
    { id: 'e1', source: 'start', target: 'pull' },
    { id: 'e2', source: 'pull', target: 'news' },
    { id: 'e3', source: 'news', target: 'llm' },
    { id: 'e4', source: 'llm', target: 'save' },
    { id: 'e5', source: 'save', target: 'output' }
  ]
  return { nodes, edges }
}

async function main() {
  const results: string[] = []
  for (const [key, { label, spec }] of Object.entries(DIRECTION_SPECS)) {
    const name = `市场情报研判-${label}`
    let definitionId: number
    const existed = await WorkflowDefinition.findOne({ where: { name } as never })
    if (existed) {
      definitionId = (existed as any).id
      results.push(`定义已存在跳过创建：#${definitionId} ${name}`)
    } else {
      const graph = buildGraph(key, label, spec)
      const row = await workflowService.create({ name, description: `市场情报自动化研判（${label}方向，09:00/21:00 双时点，slot 按触发时刻自动判定）`, nodes: graph.nodes, edges: graph.edges }, 1)
      definitionId = (row as any).id
      results.push(`定义创建成功：#${definitionId} ${name}（nodes=${graph.nodes.length}）`)
    }

    const jobName = key === 'tech' ? '市场情报研判触发-科技（内置）' : '市场情报研判触发-国债红利低波（内置）'
    const job = await CronJob.findOne({ where: { name: jobName } as never })
    if (job) {
      await (job as any).update({ config: { definitionId }, enabled: true })
      results.push(`定时任务已回填并启用：${jobName} → definitionId=${definitionId}`)
    } else {
      // seed sync 语义为「存在即跳过」：此处直写的行重启后不会被覆盖，与 BUILTIN_JOB_SEEDS 一致
      await CronJob.create({
        name: jobName,
        type: 'workflowTrigger',
        description: `每日 09:00/21:00 触发${label}方向研判工作流（C.11 脚本创建；画布 slot 按触发时刻自动判定 am/pm）`,
        scheduleType: 'cron',
        schedule: '0 9,21 * * *',
        config: { definitionId },
        enabled: true
      } as never)
      results.push(`定时任务已创建并启用：${jobName} → definitionId=${definitionId}`)
    }

    // 订阅 KV：仅当方向 quoteSources/newsSources 为空时补默认源
    const repo = new CronConfigRepository()
    const sub: any = (await repo.getJson(MARKET_SUBSCRIPTION_KEY)) ?? JSON.parse(JSON.stringify(DEFAULT_SUBSCRIPTION))
    const dir = (sub.directions ?? []).find((d: any) => d.key === key)
    if (dir) {
      let patched = false
      if (!Array.isArray(dir.quoteSources) || dir.quoteSources.length === 0) {
        dir.quoteSources = spec.quoteSources
        patched = true
      }
      if (!Array.isArray(dir.newsSources) || dir.newsSources.length === 0) {
        dir.newsSources = spec.newsSources
        patched = true
      }
      if (patched) {
        await repo.setJson(MARKET_SUBSCRIPTION_KEY, sub, '市场情报订阅配置')
        results.push(`订阅 KV 已补默认源：${label}（quote=${dir.quoteSources.length}/news=${dir.newsSources.length}）`)
      }
    }
  }

  // 清理旧版孤儿 seed 行（老 seed 名「市场情报研判触发（内置）」已拆分为科技/国债两条，definitionId=0 无业务价值）
  const legacy = await CronJob.findOne({ where: { name: '市场情报研判触发（内置）', type: 'workflowTrigger' } as never })
  if (legacy) {
    await (legacy as any).destroy()
    results.push('已清理旧版孤儿 seed 行：市场情报研判触发（内置）')
  }
  console.log(results.join('\n'))
  await seq.close()
}

main().catch(e => {
  console.error('FAILED:', e instanceof Error ? (e.stack ?? e.message) : e)
  process.exit(1)
})
