/**
 * 42 工作流接盘中事件链（2026-11-10 事件关联分析需求）：
 * 1. 订阅配置 pan_market 方向补 newsSources（cls/wallstreetcn/jin10/sina7x24）
 * 2. graph 在 save_pan(=save) 与 anomaly 之间插入：pull_news → save_news(纯新闻落库) → event_analysis
 *    链变为：save → pull_news → save_news → event_analysis → anomaly → output
 * 幂等：订阅 newsSources 非空跳过；graph 已有 pull_news 跳过。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-news-chain.ts
 */
const BASE = 'http://localhost:3279'
const NEWS_SOURCES = [{ source: 'cls' }, { source: 'wallstreetcn' }, { source: 'jin10' }, { source: 'sina7x24' }]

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

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' }, undefined, 'POST')
  const token = login.token

  // ---------- 1. 订阅配置 pan_market 补新闻源 ----------
  const sub = await api('/api/market/subscription', undefined, token)
  const pan = sub.directions.find((d: any) => d.key === 'pan_market')
  if (!pan) throw new Error('订阅配置缺 pan_market 方向（先跑 import-pan-market.ts）')
  if (!pan.newsSources?.length) {
    pan.newsSources = NEWS_SOURCES
    await api('/api/market/subscription', sub, token, 'PUT')
    console.log('订阅配置 pan_market 已补新闻源（cls/wallstreetcn/jin10/sina7x24）')
  } else {
    console.log('pan_market 新闻源已存在，跳过')
  }

  // ---------- 2. 42 graph 插入新闻链 ----------
  const def = await api('/api/workflow/detail?id=42', undefined, token)
  const nodes: any[] = def.nodes || []
  const edges: any[] = def.edges || []
  if (nodes.some(n => n.id === 'pull_news')) {
    console.log('#42 已有新闻链，跳过')
    return
  }
  const savePan = nodes.find(n => n.id === 'save')
  const anomaly = nodes.find(n => n.id === 'anomaly')
  if (!savePan || !anomaly) throw new Error('#42 缺 save/anomaly 节点（先跑 upgrade-intraday/wire-anomaly）')

  nodes.push(
    { id: 'pull_news', name: '盘中新闻并采', type: 'newsPull', config: { direction: 'pan_market', sources: JSON.stringify(pan.newsSources), limit: 40 }, position: { x: (savePan.position?.x ?? 660) + 220, y: (savePan.position?.y ?? 0) + 120 } },
    { id: 'save_news', name: '新闻落库', type: 'marketSave', config: { direction: 'pan_market', newsRef: '{{pull_news.news}}', slot: '' }, position: { x: (savePan.position?.x ?? 660) + 440, y: (savePan.position?.y ?? 0) + 120 } },
    { id: 'event_analysis', name: '事件关联分析', type: 'marketEventAnalysis', config: { newsRef: '{{save_news.newsNewTitles}}' }, position: { x: (savePan.position?.x ?? 660) + 660, y: (savePan.position?.y ?? 0) + 120 } }
  )
  const direct = edges.filter(e => e.source === 'save' && e.target === anomaly.id)
  for (const e of direct) e.target = 'pull_news'
  edges.push(
    { id: 'e_news_save', source: 'pull_news', target: 'save_news' },
    { id: 'e_news_event', source: 'save_news', target: 'event_analysis' },
    { id: 'e_event_anomaly', source: 'event_analysis', target: anomaly.id }
  )

  await api('/api/workflow/update', { id: 42, name: def.name, description: def.description, nodes, edges, settings: def.settings, enabled: def.enabled }, token)
  console.log('#42 新闻事件链已接入：save_pan → pull_news → save_news → event_analysis → anomaly → output')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
