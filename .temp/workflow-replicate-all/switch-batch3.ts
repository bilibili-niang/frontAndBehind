/**
 * 切换批次 3（最后 3 个）：定义对齐「实际生效行」口径 → 实跑验证 → 启用触发 → 停用原行。
 * 生效行与 seed 不同的以生效行为准（1:1 复刻的对象是正在运行的行为）：
 * - panCrawl: 生效行 cron 每 3 小时（0 star-slash-3 star star），createTask pageLimit=2 + 豆瓣热门/高分 + douban,maoyan
 * - seoPush:  生效行 interval 1 天，engines=[google_sitemap]
 * - mailReport: 生效行 cron '0 9,21 * * *'（与既有定义一致，无改动）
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

async function findDefinition(keyword: string) {
  const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(keyword)}&size=20`)
  return (list.body?.data?.records || []).find(r => r.name.startsWith(keyword)) ?? null
}
async function runAndPoll(definitionId: number, maxSec: number) {
  const run = await api('POST', '/workflow/run', { definitionId, input: {} })
  const runId = run.body?.data?.runId
  if (!Number.isInteger(runId)) return { status: 'trigger-failed', steps: [] as any[], runId }
  let data: any = null
  for (let i = 0; i < maxSec / 2; i++) {
    await sleep(2000)
    data = (await api('GET', `/workflow/run/detail?runId=${runId}`)).body?.data
    if (data?.status && data.status !== 'running') break
  }
  return { status: data?.status ?? 'timeout', steps: data?.steps || [], error: data?.error, runId }
}

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录', login.body?.success === true)
  token = login.body?.data?.token || ''

  // ===== 1. 定义对齐生效口径 =====
  const panDef = await findDefinition('网盘资源爬取（panCrawl）')
  if (panDef) {
    const node = panDef.nodes.find((n: any) => n.type === 'panCrawlCreateTask')
    node.config = { pageLimit: 2, keywordSources: 'douban,maoyan', doubanTags: '热门,高分' }
    const upd = await api('POST', '/workflow/update', { id: panDef.id, name: panDef.name, description: panDef.description, nodes: panDef.nodes, edges: panDef.edges })
    ok('panCrawl 定义对齐生效口径（pageLimit2/豆瓣热门高分/douban+maoyan）', upd.body?.success === true, upd.body?.msg)
  }
  const seoDef = await findDefinition('SEO 推送（seoPush）')
  if (seoDef) {
    const node = seoDef.nodes.find((n: any) => n.type === 'seoPushEngines')
    node.config = { urls: '{{a.urls}}', engines: 'google_sitemap', triggerType: 'cron' }
    const upd = await api('POST', '/workflow/update', { id: seoDef.id, name: seoDef.name, description: seoDef.description, nodes: seoDef.nodes, edges: seoDef.edges })
    ok('seoPush 定义对齐生效口径（engines=google_sitemap）', upd.body?.success === true, upd.body?.msg)
  }

  // ===== 2. 实跑三个定义（真实效果各一次，与例行执行等同） =====
  const runs: Array<{ keyword: string; maxSec: number; label: string }> = [
    { keyword: '网盘资源爬取（panCrawl）', maxSec: 120, label: 'panCrawl（守卫+建任务，爬取异步自跑）' },
    { keyword: 'SEO 推送（seoPush）', maxSec: 900, label: 'seoPush（google_sitemap 全量推送）' },
    { keyword: '数据日报（mailReport）', maxSec: 300, label: 'mailReport（真实发送日报）' }
  ]
  for (const item of runs) {
    const def = await findDefinition(item.keyword)
    if (!def) { ok(`定义存在「${item.label}」`, false); continue }
    const r = await runAndPoll(def.id, item.maxSec)
    ok(`实跑「${item.label}」success`, r.status === 'success', { status: r.status, error: r.error, runId: r.runId, nodes: r.steps.map(s => `${s.nodeType}:${s.status}`).join(',') })
  }

  // ===== 3. 切换：启用触发（调度=生效口径）+ 停用生效原行 =====
  const switches: Array<{ defKeyword: string; originRowId: string; schedule: any }> = [
    { defKeyword: '网盘资源爬取（panCrawl）', originRowId: '1da2941f05fd481e977fbbb3ffd33e69', schedule: { scheduleType: 'cron', schedule: '0 */3 * * *' } },
    { defKeyword: 'SEO 推送（seoPush）', originRowId: 'b97fe5da522e407a8e56585a75377d98', schedule: { scheduleType: 'interval', intervalValue: 1440, intervalUnit: 'minute' } },
    { defKeyword: '数据日报（mailReport）', originRowId: '21c3be487597', schedule: { scheduleType: 'cron', schedule: '0 9,21 * * *' } }
  ]
  const jobs = (await api('GET', '/cron/jobs?size=200')).body?.data?.records || []
  for (const sw of switches) {
    const def = await findDefinition(sw.defKeyword)
    const trigger = jobs.find(j => j.type === 'workflowTrigger' && j.config?.definitionId === def?.id)
    if (!trigger) { ok(`触发任务存在「${sw.defKeyword}」`, false); continue }
    const upd = await api('PUT', `/cron/jobs/${trigger.id}`, sw.schedule)
    ok(`触发调度=生效口径「${sw.defKeyword.slice(0, 8)}」`, upd.body?.success === true, upd.body?.msg)
    const enable = await api('POST', `/cron/jobs/${trigger.id}/start`)
    ok(`启用触发「${sw.defKeyword.slice(0, 8)}」`, enable.body?.success === true)
    const origin = jobs.find(j => j.id === sw.originRowId)
    if (origin?.enabled) {
      const stop = await api('POST', `/cron/jobs/${origin.id}/stop`)
      ok(`停用原生效行「${sw.defKeyword.slice(0, 8)}」`, stop.body?.success === true)
    } else {
      ok(`原生效行已停用「${sw.defKeyword.slice(0, 8)}」`, true)
    }
  }

  // ===== 4. 终态全景 =====
  const jobs2 = (await api('GET', '/cron/jobs?size=200')).body?.data?.records || []
  const originTypes = ['panCrawl', 'mailReport', 'seoPush']
  const leftover = jobs2.filter(j => originTypes.includes(j.type) && j.enabled)
  ok('三任务原行全部停用', leftover.length === 0, leftover.map(j => j.id).join(','))
  const triggerEnabled = jobs2.filter(j => j.type === 'workflowTrigger' && j.enabled)
  ok(`工作流触发启用总数 16（13+3）`, triggerEnabled.length === 16, triggerEnabled.length)

  console.log('\n===== 切换批次 3 结果 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
