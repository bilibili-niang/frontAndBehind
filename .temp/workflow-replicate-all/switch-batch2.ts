/**
 * 切换批次 2（上一轮补测完整实跑过的 9 个）：调度/定义参数对齐 seed → 启用触发 → 停用原任务。
 * 先修定义参数（metaEnrich limit 500 / itemAutoMatch limit 200），再修触发调度，再切换。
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

interface Sw {
  originType: string
  defKeyword: string
  schedule: { scheduleType: 'cron' | 'interval'; schedule?: string; intervalValue?: number; intervalUnit?: 'minute' | 'hour' }
  /** 定义内需对齐 seed 的节点参数修正：nodeType → config 补丁 */
  nodeConfigPatch?: { nodeType: string; config: Record<string, any> }
}

const SWITCHES: Sw[] = [
  { originType: 'contentDedup', defKeyword: '内容去重（contentDedup）', schedule: { scheduleType: 'cron', schedule: '0 7 * * *' } },
  { originType: 'telegramChannel', defKeyword: 'TG 频道监听（telegramChannel）', schedule: { scheduleType: 'interval', intervalValue: 10, intervalUnit: 'minute' } },
  { originType: 'alertCheck', defKeyword: '管线告警巡检（alertCheck）', schedule: { scheduleType: 'interval', intervalValue: 30, intervalUnit: 'minute' } },
  { originType: 'resupply', defKeyword: '补货（resupply）', schedule: { scheduleType: 'interval', intervalValue: 24, intervalUnit: 'hour' } },
  { originType: 'tvFollow', defKeyword: '追剧订阅（tvFollow）', schedule: { scheduleType: 'interval', intervalValue: 24, intervalUnit: 'hour' } },
  { originType: 'aiReview', defKeyword: 'AI 资源审查（aiReview）', schedule: { scheduleType: 'interval', intervalValue: 6, intervalUnit: 'hour' } },
  { originType: 'itemAutoMatch', defKeyword: '条目自动匹配（itemAutoMatch）', schedule: { scheduleType: 'cron', schedule: '0 */6 * * *' }, nodeConfigPatch: { nodeType: 'itemAutoMatchList', config: { limit: 200 } } },
  { originType: 'metaEnrich', defKeyword: '元数据刮削（metaEnrich）', schedule: { scheduleType: 'interval', intervalValue: 2, intervalUnit: 'hour' }, nodeConfigPatch: { nodeType: 'metaEnrichList', config: { limit: 500 } } },
  { originType: 'tmdbIngest', defKeyword: 'TMDB 片单收录（tmdbIngest）', schedule: { scheduleType: 'interval', intervalValue: 6, intervalUnit: 'hour' } }
]

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录', login.body?.success === true)
  token = login.body?.data?.token || ''

  for (const sw of SWITCHES) {
    const def = (await api('GET', `/workflow/list?keyword=${encodeURIComponent(sw.defKeyword)}&size=20`).then(r =>
      (r.body?.data?.records || []).find(x => x.name.startsWith(sw.defKeyword))
    ))
    if (!def) { ok(`定义存在「${sw.defKeyword}」`, false); continue }

    // 1. 定义节点参数对齐 seed
    if (sw.nodeConfigPatch) {
      const { nodeType, config } = sw.nodeConfigPatch
      const node = def.nodes.find((n: any) => n.type === nodeType)
      if (node && JSON.stringify(node.config) !== JSON.stringify({ ...node.config, ...config })) {
        node.config = { ...node.config, ...config }
        const upd = await api('POST', '/workflow/update', { id: def.id, name: def.name, description: def.description, nodes: def.nodes, edges: def.edges })
        ok(`定义参数对齐 seed「${sw.originType}」（${nodeType}）`, upd.body?.success === true, upd.body?.msg)
      } else {
        ok(`定义参数已对齐 seed「${sw.originType}」`, true)
      }
    }

    // 2. 触发任务：调度对齐 + 启用
    const triggers = await api('GET', '/cron/jobs?type=workflowTrigger&size=100')
    const trigger = (triggers.body?.data?.records || []).find(j => j.config?.definitionId === def.id)
    if (!trigger) { ok(`触发任务存在「${sw.originType}」`, false); continue }
    const needFix =
      trigger.scheduleType !== sw.schedule.scheduleType ||
      (sw.schedule.schedule !== undefined && trigger.schedule !== sw.schedule.schedule) ||
      (sw.schedule.intervalValue !== undefined &&
        (Number(trigger.intervalValue) !== sw.schedule.intervalValue || trigger.intervalUnit !== sw.schedule.intervalUnit))
    if (needFix) {
      const payload: any = { scheduleType: sw.schedule.scheduleType }
      if (sw.schedule.schedule !== undefined) payload.schedule = sw.schedule.schedule
      if (sw.schedule.intervalValue !== undefined) {
        payload.intervalValue = sw.schedule.intervalValue
        payload.intervalUnit = sw.schedule.intervalUnit
      }
      const upd = await api('PUT', `/cron/jobs/${trigger.id}`, payload)
      ok(`触发调度修正为原口径「${sw.originType}」`, upd.body?.success === true, upd.body?.msg)
    } else {
      ok(`触发调度已一致「${sw.originType}」`, true)
    }
    const enable = await api('POST', `/cron/jobs/${trigger.id}/start`)
    ok(`启用工作流触发「${sw.originType}」`, enable.body?.success === true, enable.body?.msg)

    // 3. 停用原任务
    const originJobs = await api('GET', `/cron/jobs?type=${sw.originType}&size=20`)
    const origin = (originJobs.body?.data?.records || [])[0]
    if (!origin) { ok(`原任务存在「${sw.originType}」`, false); continue }
    const stop = await api('POST', `/cron/jobs/${origin.id}/stop`)
    ok(`停用原任务「${sw.originType}」`, stop.body?.success === true, stop.body?.msg)
  }

  // 终态核对
  const jobs = await api('GET', '/cron/jobs?size=100')
  const recs = jobs.body?.data?.records || []
  for (const sw of SWITCHES) {
    const origin = recs.find(j => j.type === sw.originType)
    const def = await api('GET', `/workflow/list?keyword=${encodeURIComponent(sw.defKeyword)}&size=5`).then(r =>
      (r.body?.data?.records || []).find(x => x.name.startsWith(sw.defKeyword))
    )
    const trig = recs.find(j => j.type === 'workflowTrigger' && j.config?.definitionId === def?.id)
    ok(`终态「${sw.originType}」原任务停用 + 触发启用`,
      origin?.enabled === false && trig?.enabled === true,
      { origin: origin?.enabled, trigger: trig?.enabled, next: trig?.nextRunAt })
  }

  console.log('\n===== 切换批次 2 结果 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
