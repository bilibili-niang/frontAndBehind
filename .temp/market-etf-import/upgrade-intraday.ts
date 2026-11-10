/**
 * 盘中加密采集改造（2026-11-10，用户拍板：盘中加密采集）：
 * 1. 工作流 42（全市场ETF采集）graph 扩成三方向串行采集链：
 *    start → pull_tech → save_tech → pull_bond → save_bond → pull_pan → save_pan → output
 *    （行情表为日快照语义：盘中轮以最新价同键覆盖，当日数据点在盘中实时更新、收盘后定格）
 * 2. cron 任务 schedule 改 `0 10,11,14,21 * * 1-5`：10:00/11:00/14:00 盘中三轮 + 21:00 收盘轮
 *    （去掉原 09:10 盘前轮——与 09:00 研判轮重复采集同键数据）
 * 幂等：graph 已是三方向链则跳过；cron schedule 一致则跳过。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\upgrade-intraday.ts
 */
const BASE = 'http://localhost:3279'
const NEW_SCHEDULE = '0 10,11,14,21 * * 1-5'
const JOB_NAME = '全市场ETF采集触发（pan_market）'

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

const SEGMENTS = [
  { key: 'tech', pullName: '科技行情采集', saveName: '科技行情落库' },
  { key: 'bond_dividend_lowvol', pullName: '红利债行情采集', saveName: '红利债行情落库' },
  { key: 'pan_market', pullName: 'ETF全量行情并采', saveName: 'ETF行情落库' }
]

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' })
  const token = login.token

  // ---------- 1. 订阅配置（取三方向 quoteSources 快照） ----------
  const sub = await api('/api/market/subscription', undefined, token)
  const sourcesOf = (key: string) => {
    const dir = sub.directions.find((d: any) => d.key === key)
    if (!dir?.quoteSources?.length) throw new Error(`订阅配置缺方向 ${key} 的 quoteSources`)
    return JSON.stringify(dir.quoteSources)
  }

  // ---------- 2. 工作流 42 graph 扩三方向 ----------
  const def = await api('/api/workflow/detail?id=42', undefined, token)
  const nodes: any[] = def.nodes || []
  if (nodes.some(n => n.id === 'pull_bond')) {
    console.log('工作流 #42 已是三方向采集链，跳过 graph 改造')
  } else {
    // 复用现有 pull/save 作为 pan 段，插入 tech/bond 段
    const panPull = nodes.find(n => n.id === 'pull')
    const panSave = nodes.find(n => n.id === 'save')
    const output = nodes.find(n => n.type === 'output')
    if (!panPull || !panSave || !output) throw new Error('#42 缺核心节点')

    const newNodes: any[] = [{ id: 'start', name: '开始', type: 'start', config: {}, position: { x: 0, y: 0 } }, output]
    const newEdges: any[] = []
    let x = 220
    let prevId = 'start'
    for (const seg of SEGMENTS) {
      const pullId = seg.key === 'pan_market' ? 'pull' : `pull_${seg.key}`
      const saveId = seg.key === 'pan_market' ? 'save' : `save_${seg.key}`
      const existingPull = nodes.find(n => n.id === pullId)
      const existingSave = nodes.find(n => n.id === saveId)
      newNodes.push({
        id: pullId,
        name: seg.pullName,
        type: 'marketPull',
        config: { direction: seg.key, sources: sourcesOf(seg.key), concurrency: existingPull?.config?.concurrency ?? 3 },
        position: existingPull?.position ?? { x, y: 0 }
      })
      newNodes.push({
        id: saveId,
        name: seg.saveName,
        type: 'marketSave',
        config: { direction: seg.key, quotesRef: `{{${pullId}.quotes}}`, slot: '' },
        position: existingSave?.position ?? { x: x + 220, y: 0 }
      })
      newEdges.push({ id: `e_${pullId}`, source: prevId, target: pullId })
      newEdges.push({ id: `e_${saveId}`, source: pullId, target: saveId })
      prevId = saveId
      x += 440
    }
    newEdges.push({ id: 'e_out', source: prevId, target: output.id })

    const description = '行情快照采集（全方向，2026-11-10 盘中加密改造）：每日 10:00/11:00/14:00 盘中三轮 + 21:00 收盘轮。' +
      'tech 精选池 / bond_dividend_lowvol 精选池 / pan_market 全景池（Top 500）三段串行采集落库；' +
      '行情表为日快照语义（uk=日期+方向+标的+源），盘中轮以最新价同键覆盖——当日数据点盘中实时更新、收盘后定格。仅采集不研判不发邮件'
    await api('/api/workflow/update', { id: 42, name: def.name, description, nodes: newNodes, edges: newEdges, settings: def.settings, enabled: def.enabled }, token)
    console.log('工作流 #42 已改造为三方向串行采集链')
  }

  // ---------- 3. cron 任务改盘中密集时点 ----------
  const jobs = await api('/api/cron/jobs?page=1&size=100', undefined, token)
  const job = jobs.records?.find((j: any) => j.name === JOB_NAME)
  if (!job) throw new Error(`找不到 cron 任务：${JOB_NAME}`)
  if (job.schedule === NEW_SCHEDULE) {
    console.log(`cron 任务 #${job.id} schedule 已是 ${NEW_SCHEDULE}，跳过`)
  } else {
    await api(`/api/cron/jobs/${job.id}`, { name: job.name, type: job.type, description: job.description, scheduleType: 'cron', schedule: NEW_SCHEDULE, config: job.config }, token, 'PUT')
    console.log(`cron 任务 #${job.id} schedule：${job.schedule} → ${NEW_SCHEDULE}`)
  }

  console.log('\n盘中加密采集改造完成。时点：10:00 / 11:00 / 14:00 盘中 + 21:00 收盘（工作日）')
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
