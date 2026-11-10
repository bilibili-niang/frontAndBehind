/**
 * 高频轮询接线（2026-11-10 市场消息高频轮询需求，.docs/11-10/市场消息高频轮询需求.md §3）：
 * 1. 创建工作流 A「盘中新闻高频巡检」：start → pull_news(pan_market 多源) → save_news(纯新闻落库) → output，不挂 LLM
 * 2. 创建工作流 B「新闻聚合研判」：start → batch_analysis(marketNewsBatchAnalysis) → output
 * 3. 两条 workflowTrigger cron：巡检「每5分钟 8~22点」（阶段一试探间隔），聚合「每15分钟 8~22点」
 * 幂等：工作流按 name 查重跳过；cron 按 name 查重跳过（已存在则校验 schedule 一致）。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-highfreq-polling.ts
 */
const BASE = 'http://localhost:3279'
let SUB = ''

async function api(path: string, body?: any, token?: string, method?: string) {
  const res = await fetch(BASE + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token, 'Blade-Auth': token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json()
  if (!json.success) throw new Error(`${path} 失败: ${json.msg}`)
  return json.data
}

async function ensureWorkflow(name: string, description: string, nodes: any[], edges: any[]): Promise<number> {
  const defs = await api('/api/workflow/list?page=1&size=100', undefined, SUB)
  const existing = defs.records?.find((d: any) => d.name === name)
  if (existing) {
    console.log(`工作流已存在 #${existing.id}「${name}」，跳过创建`)
    return existing.id
  }
  const created = await api('/api/workflow/create', { name, description, nodes, edges, enabled: 1 }, SUB)
  console.log(`工作流已创建 #${created.id}「${name}」`)
  return created.id
}

async function ensureTrigger(name: string, description: string, schedule: string, defId: number) {
  const jobs = await api('/api/cron/jobs?page=1&size=100', undefined, SUB)
  const dup = jobs.records?.find((j: any) => j.name === name)
  if (dup) {
    if (dup.schedule !== schedule) throw new Error(`cron 任务「${name}」已存在但 schedule 不一致：${dup.schedule} ≠ ${schedule}`)
    console.log(`cron 任务已存在 #${dup.id}「${name}」（enabled=${dup.enabled}），跳过创建`)
    return
  }
  const created = await api('/api/cron/jobs', {
    name,
    type: 'workflowTrigger',
    description,
    scheduleType: 'cron',
    schedule,
    config: { definitionId: defId }
  }, SUB)
  await api(`/api/cron/jobs/${created.id}/start`, undefined, SUB, 'POST')
  console.log(`cron 任务已创建并启用 #${created.id}「${name}」（${schedule} → 工作流 #${defId}）`)
}

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' }, undefined, 'POST')
  SUB = login.token
  const sub = await api('/api/market/subscription', undefined, SUB)
  const pan = sub.directions.find((d: any) => d.key === 'pan_market')
  if (!pan?.newsSources?.length) throw new Error('订阅配置 pan_market 缺 newsSources（先跑 wire-news-chain.ts）')

  // ---------- 工作流 A：盘中新闻高频巡检（纯采集落库，不挂 LLM） ----------
  const pollId = await ensureWorkflow(
    '盘中新闻高频巡检（pan_market）',
    '市场消息高频轮询（2026-11-10）：盘中每 5 分钟多源并采股票/基金快讯纯落库（无 LLM/邮件），消息落库时效从最长 3 小时压到 5 分钟；LLM 分析独立走「新闻聚合研判」15 分钟批。阶段一试探间隔，验证不限流后压 2~3 分钟',
    [
      { id: 'start', name: '开始', type: 'start', config: {}, position: { x: 0, y: 0 } },
      { id: 'pull_news', name: '高频新闻并采', type: 'newsPull', config: { direction: 'pan_market', sources: JSON.stringify(pan.newsSources), limit: 40 }, position: { x: 220, y: 0 } },
      { id: 'save_news', name: '新闻落库', type: 'marketSave', config: { direction: 'pan_market', newsRef: '{{pull_news.news}}', slot: '' }, position: { x: 440, y: 0 } },
      { id: 'output', name: '结束', type: 'output', config: {}, position: { x: 660, y: 0 } }
    ],
    [
      { id: 'e1', source: 'start', target: 'pull_news' },
      { id: 'e2', source: 'pull_news', target: 'save_news' },
      { id: 'e3', source: 'save_news', target: 'output' }
    ]
  )

  // ---------- 工作流 B：新闻聚合研判（15 分钟批 LLM） ----------
  const batchId = await ensureWorkflow(
    '新闻聚合研判（15分钟批）',
    '市场消息高频轮询（2026-11-10）：每 15 分钟按「上次成功分析时点」滑动窗口读 market_news 增量，攒批喂 LLM 聚合分析落 market_event_impact；high 级即时邮件；无增量静默；失败批次不推进窗口自动扩大重试',
    [
      { id: 'start', name: '开始', type: 'start', config: {}, position: { x: 0, y: 0 } },
      { id: 'batch_analysis', name: '聚合研判', type: 'marketNewsBatchAnalysis', config: {}, position: { x: 220, y: 0 } },
      { id: 'output', name: '结束', type: 'output', config: {}, position: { x: 440, y: 0 } }
    ],
    [
      { id: 'e1', source: 'start', target: 'batch_analysis' },
      { id: 'e2', source: 'batch_analysis', target: 'output' }
    ]
  )

  // ---------- 两条 workflowTrigger cron ----------
  await ensureTrigger(
    '盘中新闻高频巡检触发（pan_market）',
    '盘中每 5 分钟触发高频新闻巡检（阶段一试探间隔「每5分钟 8~22点」，验证不限流后压 2~3 分钟）；上一轮未结束 workflowTrigger 自动跳过（running 互斥）',
    '*/5 8-22 * * *',
    pollId
  )
  await ensureTrigger(
    '新闻聚合研判触发（15分钟批）',
    '每 15 分钟触发新闻聚合研判（8~22 点）；与巡检解耦，按滑动窗口取增量，无增量静默零 LLM 调用',
    '*/15 8-22 * * *',
    batchId
  )

  console.log('高频轮询接线完成')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
