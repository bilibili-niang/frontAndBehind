/**
 * 补测脚本：剩余 13 个复刻工作流逐个实跑（2026-10-22）
 *
 * 副作用分级策略：
 * - 直接实跑定义（原 job 本就例行执行，跑一次=提前执行当晚批次）：
 *   contentDedup / telegramChannel / alertCheck / resupply / tvFollow / aiReview /
 *   itemAutoMatch / metaEnrich / treeRefresh / tmdbIngest
 * - 只读变体验证（避免真实发邮件/34k URL 推送/启动真实爬取）：
 *   mailReport（send dryRun=true）/ seoPush（只跑 collectUrls）/ panCrawl（只跑 守卫+条件）
 *   变体定义跑完即删。
 */
const BASE = process.env.WF_BASE || 'http://127.0.0.1:3279/api'

const results: string[] = []
function ok(name: string, cond: boolean, extra?: unknown) {
  results.push((cond ? 'PASS  ' : 'FAIL  ') + name + (cond ? '' : '  ' + JSON.stringify(extra)))
}
let token = ''
async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return { status: res.status, body: await res.json().catch(() => null) as any }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const N = (id: string, type: string, name: string, config: Record<string, any> = {}, x = 0) =>
  ({ id, type, name, position: { x, y: 200 }, config })
const E = (source: string, target: string, sourceHandle?: string) =>
  ({ id: `e-${source}-${target}${sourceHandle ?? ''}`, source, target, ...(sourceHandle ? { sourceHandle } : {}) })

async function findDefinition(keyword: string): Promise<any | null> {
  const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(keyword)}&size=50`)
  return (list.body?.data?.records || []).find((r: any) => r.name.startsWith(keyword)) ?? null
}

/** 实跑一个定义到终态，返回 { status, steps } */
async function runAndPoll(definitionId: number, maxSec: number): Promise<{ status: string; steps: any[]; error?: string }> {
  const run = await api('POST', '/workflow/run', { definitionId, input: {} })
  const runId = run.body?.data?.runId
  if (!Number.isInteger(runId)) return { status: 'trigger-failed: ' + run.body?.msg, steps: [] }
  let data: any = null
  for (let i = 0; i < (maxSec / 2) | 0; i++) {
    await sleep(2000)
    data = (await api('GET', `/workflow/run/detail?runId=${runId}`)).body?.data
    if (data?.status && data.status !== 'running') break
  }
  return { status: data?.status ?? 'timeout', steps: data?.steps || [], error: data?.error }
}

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录', login.body?.success === true)
  token = login.body?.data?.token || ''

  // ===== A 组：直接实跑定义 =====
  const direct: Array<{ keyword: string; assert: (steps: any[]) => boolean; label: string }> = [
    { keyword: '内容去重（contentDedup）', label: '去重下架', assert: s => s.some(x => x.nodeType === 'contentDedupRun' && x.status === 'success') },
    { keyword: 'TG 频道监听（telegramChannel）', label: '频道拉取', assert: s => s.some(x => x.nodeType === 'telegramChannelPull' && x.status === 'success') },
    { keyword: '管线告警巡检（alertCheck）', label: '告警巡检', assert: s => s.some(x => x.nodeType === 'alertCheck' && x.status === 'success') },
    { keyword: '补货（resupply）', label: '补货批次', assert: s => s.some(x => x.nodeType === 'resupply' && x.status === 'success') },
    { keyword: '追剧订阅（tvFollow）', label: '追剧批次', assert: s => s.some(x => x.nodeType === 'tvFollow' && x.status === 'success') },
    { keyword: 'AI 资源审查（aiReview）', label: 'AI 审查批次', assert: s => s.some(x => x.nodeType === 'aiReview' && x.status === 'success') },
    { keyword: '条目自动匹配（itemAutoMatch）', label: '条目匹配批次', assert: s => s.some(x => x.nodeType === 'itemAutoMatchList' && x.status === 'success') },
    { keyword: '元数据刮削（metaEnrich）', label: '刮削批次', assert: s => s.some(x => x.nodeType === 'metaEnrichList' && x.status === 'success') },
    { keyword: 'TMDB 片单收录（tmdbIngest）', label: '收录轮', assert: s => s.some(x => x.nodeType === 'tmdbIngestRound' && x.status === 'success') },
    { keyword: '文件树刷新（treeRefresh）', label: '优先级队列', assert: s => s.some(x => x.nodeType === 'treeStartJob' && x.status === 'success') && s.some(x => x.nodeType === 'treeQueueCount' && x.status === 'success') }
  ]

  for (const item of direct) {
    const def = await findDefinition(item.keyword)
    if (!def) {
      ok(`定义存在「${item.keyword}」`, false)
      continue
    }
    const r = await runAndPoll(def.id, item.keyword.includes('TMDB') ? 600 : 240)
    const pass = r.status === 'success' && item.assert(r.steps)
    ok(`实跑「${item.label}」 success 且关键节点成功`, pass, { status: r.status, error: r.error, nodes: r.steps.map(s => `${s.nodeType}:${s.status}`).join(',') })
  }

  // ===== B 组：只读变体（跑完即删） =====
  const probes: Array<{ name: string; nodes: any[]; edges: any[]; assert: (steps: any[]) => boolean; label: string }> = [
    {
      name: `zz-补测-邮件日报dryRun ${Date.now()}`,
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'mailReportCollect', '采集', {}, 180),
        N('b', 'mailReportSend', '发送(dryRun)', { data: '{{a}}', dryRun: true }, 360),
        N('out', 'output', '输出', { mapping: 'dryRun={{b.dryRun}}\nnewTotal={{b.newTotal}}\ntotal={{b.total}}' }, 540)
      ],
      edges: [E('start', 'a'), E('a', 'b'), E('b', 'out')],
      assert: s => s.some(x => x.nodeType === 'mailReportSend' && x.status === 'success' && x.output?.dryRun === true && x.output?.total !== null),
      label: '邮件日报 dryRun（不真实发送）'
    },
    {
      name: `zz-补测-SEO收集 ${Date.now()}`,
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'seoCollectUrls', '收集URL', {}, 180),
        N('out', 'output', '输出', { mapping: 'count={{a.count}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')],
      assert: s => s.some(x => x.nodeType === 'seoCollectUrls' && x.status === 'success' && (x.output?.count ?? 0) > 1000),
      label: 'SEO URL 收集（只读；推送引擎不跑避免 34k 重复推送）'
    },
    {
      name: `zz-补测-爬取守卫 ${Date.now()}`,
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('g', 'panCrawlZombieGuard', '守卫', {}, 180),
        N('cond', 'condition', '可执行?', { left: '{{g.canRun}}', operator: 'eq', right: 'true' }, 360),
        N('out', 'output', '输出', { mapping: 'canRun={{g.canRun}}' }, 540)
      ],
      edges: [E('start', 'g'), E('g', 'cond'), E('cond', 'out', 'true'), E('cond', 'out', 'false')],
      assert: s => s.some(x => x.nodeType === 'panCrawlZombieGuard' && x.status === 'success') && s.some(x => x.nodeType === 'condition' && x.status === 'success'),
      label: '爬取守卫+条件（不创建真实爬取任务）'
    }
  ]
  for (const probe of probes) {
    const create = await api('POST', '/workflow/create', { name: probe.name, description: '补测临时变体，跑完即删', nodes: probe.nodes, edges: probe.edges })
    const id = create.body?.data?.id
    if (!Number.isInteger(id)) {
      ok(`补测「${probe.label}」创建`, false, create.body?.msg)
      continue
    }
    const r = await runAndPoll(id, 180)
    ok(`补测「${probe.label}」success 且断言通过`, r.status === 'success' && probe.assert(r.steps), { status: r.status, nodes: r.steps.map(s => `${s.nodeType}:${s.status}`).join(',') })
    await api('POST', '/workflow/delete', { id })
  }

  console.log('\n===== 补测结果 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
