/**
 * 切换批次 1（已实跑验证的 4 个）：启用工作流触发 + 停用原 job。
 * 切换前强制校验触发调度与原 job 逐字一致（不一致先修正）。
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

/** 目标：原 job type → [定义关键字, 原 job 的 1:1 调度] */
const SWITCHES: Array<{ originType: string; defKeyword: string; schedule: { scheduleType: 'interval'; intervalValue: number; intervalUnit: 'minute' | 'hour' } }> = [
  { originType: 'quarkKeepAlive', defKeyword: '夸克 Cookie 保活（工作流 1:1 复刻）', schedule: { scheduleType: 'interval', intervalValue: 1440, intervalUnit: 'minute' } },
  { originType: 'dataClean', defKeyword: '数据清理（dataClean）', schedule: { scheduleType: 'interval', intervalValue: 24, intervalUnit: 'hour' } },
  { originType: 'shareMaintain', defKeyword: 'Share 维护（shareMaintain）', schedule: { scheduleType: 'interval', intervalValue: 30, intervalUnit: 'minute' } },
  { originType: 'shareHealth', defKeyword: '资源健康度快照（shareHealth）', schedule: { scheduleType: 'interval', intervalValue: 24, intervalUnit: 'hour' } }
]

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录', login.body?.success === true)
  token = login.body?.data?.token || ''

  for (const sw of SWITCHES) {
    // 定义
    const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(sw.defKeyword)}&size=20`)
    const def = (list.body?.data?.records || []).find(r => r.name.startsWith(sw.defKeyword))
    if (!def) { ok(`定义存在「${sw.defKeyword}」`, false); continue }

    // 原任务与触发任务
    const originJobs = await api('GET', `/cron/jobs?type=${sw.originType}&size=20`)
    const origin = (originJobs.body?.data?.records || [])[0]
    const triggers = await api('GET', '/cron/jobs?type=workflowTrigger&size=100')
    const trigger = (triggers.body?.data?.records || []).find(j => j.config?.definitionId === def.id)
    if (!origin || !trigger) { ok(`任务齐全「${sw.originType}」`, false, { origin: !!origin, trigger: !!trigger }); continue }

    // 1. 调度对齐（不一致则修正为原 job 口径）
    const needFix =
      trigger.scheduleType !== sw.schedule.scheduleType ||
      Number(trigger.intervalValue) !== sw.schedule.intervalValue ||
      trigger.intervalUnit !== sw.schedule.intervalUnit ||
      !!trigger.schedule
    if (needFix) {
      const upd = await api('PUT', `/cron/jobs/${trigger.id}`, {
        scheduleType: sw.schedule.scheduleType,
        intervalValue: sw.schedule.intervalValue,
        intervalUnit: sw.schedule.intervalUnit
      })
      ok(`触发调度修正为原口径「${sw.originType}」`, upd.body?.success === true, upd.body?.msg)
    } else {
      ok(`触发调度已与原口径一致「${sw.originType}」`, true)
    }

    // 2. 启用工作流触发
    const enable = await api('POST', `/cron/jobs/${trigger.id}/start`)
    ok(`启用工作流触发「${sw.originType}」`, enable.body?.success === true, enable.body?.msg)

    // 3. 停用原任务
    const stop = await api('POST', `/cron/jobs/${origin.id}/stop`)
    ok(`停用原任务「${sw.originType}」`, stop.body?.success === true, stop.body?.msg)
  }

  // 终态核对
  const jobs = await api('GET', '/cron/jobs?size=100')
  const recs = jobs.body?.data?.records || []
  for (const sw of SWITCHES) {
    const origin = recs.find(j => j.type === sw.originType)
    const trigger = recs.find(j => j.type === 'workflowTrigger' && j.name.startsWith(sw.defKeyword.slice(0, 6)))
    const def = await findDefId(sw.defKeyword)
    const trig = recs.find(j => j.type === 'workflowTrigger' && j.config?.definitionId === def)
    ok(`终态「${sw.originType}」原任务停用 + 触发启用`,
      origin?.enabled === false && (trig ?? trigger)?.enabled === true,
      { origin: origin?.enabled, trigger: (trig ?? trigger)?.enabled, next: (trig ?? trigger)?.nextRunAt })
  }

  console.log('\n===== 切换批次 1 结果 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}

let tokenCacheToken = ''
async function findDefId(keyword: string): Promise<number | undefined> {
  const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(keyword)}&size=20`)
  return (list.body?.data?.records || []).find(r => r.name.startsWith(keyword))?.id
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
