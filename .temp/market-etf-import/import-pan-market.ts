/**
 * 全市场 ETF Top N 导入（2026-11-10 扩收录需求，用户拍板：Top N 全量采集 + 分层研判）：
 * 1. 订阅配置加 pan_market 方向（500 只 watched:false + tencent/sina 分组 quoteSources，60 个/组批量请求）
 * 2. 创建「全市场ETF采集」工作流（start → marketPull → marketSave(仅行情) → output，无 LLM/无新闻/无邮件）
 * 3. 建 workflowTrigger 定时任务（09:10/21:10 错峰，与研判双时点错开）并启用
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\import-pan-market.ts
 * 幂等：订阅配置方向按 key 覆盖；工作流按 name 查重跳过；cron 任务按 name 查重跳过。
 */
import { readFileSync } from 'node:fs'

const BASE = 'http://localhost:3279'
const GROUP_SIZE = 60
const TOP_N = 500

const list = JSON.parse(readFileSync('Z:\\frontAndBehind\\.temp\\market-etf-import\\etf-list.json', 'utf8')).slice(0, TOP_N)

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

const chunk = (arr: string[], size: number) => arr.reduce<string[][]>((acc, c, i) => (i % size ? acc[acc.length - 1].push(c) : acc.push([c]), acc), [])

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' })
  const token = login.token

  // ---------- 1. 订阅配置加 pan_market 方向 ----------
  const sub = await api('/api/market/subscription', undefined, token)
  if (sub.directions.some((d: any) => d.key === 'pan_market')) {
    console.log('订阅配置已含 pan_market，跳过写入')
  } else {
    sub.directions.push({
      key: 'pan_market',
      label: '全市场ETF',
      benchmark: '',
      enabled: true,
      symbols: list.map((x: any) => ({ code: x.code, name: x.name, type: 'etf', watched: false })),
      quoteSources: [
        ...chunk(list.map((x: any) => x.tencentCode), GROUP_SIZE).map((codes, i) => ({ source: 'tencent', codes, tag: `tencent-batch-${i + 1}` })),
        ...chunk(list.map((x: any) => x.sinaCode), GROUP_SIZE).map((codes, i) => ({ source: 'sina', codes, tag: `sina-batch-${i + 1}` }))
      ],
      newsSources: []
    })
    await api('/api/market/subscription', sub, token, 'PUT')
    console.log(`订阅配置已写入 pan_market：${list.length} 只标的，quoteSources ${sub.directions.at(-1).quoteSources.length} 个批量组`)
  }

  // ---------- 2. 创建全市场采集工作流 ----------
  const defs = await api('/api/workflow/list?page=1&size=100', undefined, token)
  const existing = defs.records?.find((d: any) => d.name === '全市场ETF采集（pan_market）')
  let defId: number
  if (existing) {
    defId = existing.id
    console.log(`工作流已存在 #${defId}，跳过创建`)
  } else {
    const pullSources = sub.directions.find((d: any) => d.key === 'pan_market').quoteSources
    const created = await api('/api/workflow/create', {
      name: '全市场ETF采集（pan_market）',
      description: '全市场主流 ETF Top 500 按成交额收录（2026-11-10 扩收录需求）：每日 09:10/21:10 批量采集行情入库，仅采集不研判（无 LLM/新闻/邮件），与两方向研判工作流分层',
      nodes: [
        { id: 'start', name: '开始', type: 'start', config: {}, position: { x: 0, y: 0 } },
        { id: 'pull', name: 'ETF全量行情并采', type: 'marketPull', config: { direction: 'pan_market', sources: JSON.stringify(pullSources), concurrency: 3 }, position: { x: 220, y: 0 } },
        { id: 'save', name: '行情落库', type: 'marketSave', config: { direction: 'pan_market', quotesRef: '{{pull.quotes}}', slot: '' }, position: { x: 440, y: 0 } },
        { id: 'output', name: '结束', type: 'output', config: {}, position: { x: 660, y: 0 } }
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'pull' },
        { id: 'e2', source: 'pull', target: 'save' },
        { id: 'e3', source: 'save', target: 'output' }
      ],
      enabled: 1
    }, token)
    defId = created.id
    console.log(`工作流已创建 #${defId}`)
  }

  // ---------- 3. workflowTrigger 定时任务 ----------
  const jobs = await api('/api/cron/jobs?page=1&size=100', undefined, token)
  const dup = jobs.records?.find((j: any) => j.name === '全市场ETF采集触发（pan_market）')
  if (dup) {
    console.log(`cron 任务已存在 #${dup.id}（status=${dup.status}），跳过创建`)
  } else {
    const created = await api('/api/cron/jobs', {
      name: '全市场ETF采集触发（pan_market）',
      type: 'workflowTrigger',
      description: '每日 09:10/21:10 触发全市场 ETF 采集工作流（错峰于 09:00/21:00 研判双时点）；批量接口轻量，仅采集不研判',
      scheduleType: 'cron',
      schedule: '10 9,21 * * *',
      config: { definitionId: defId }
    }, token)
    await api(`/api/cron/jobs/${created.id}/start`, undefined, token, 'POST')
    console.log(`cron 任务已创建并启用 #${created.id}（cron 10 9,21 * * * → 工作流 #${defId}）`)
  }

  console.log('\n全部完成。可触发一轮验证：node trigger 脚本或管理后台手动执行')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
