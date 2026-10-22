/** 停用全部已切换类型的遗留启用行（cron_job 表存在历史重复行），并复查全表重复 */
const BASE = process.env.WF_BASE || 'http://127.0.0.1:3279/api'

let token = ''
async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  return res.json().catch(() => null)
}

const SWITCHED = ['quarkKeepAlive', 'dataClean', 'shareMaintain', 'shareHealth', 'contentDedup', 'telegramChannel', 'alertCheck', 'resupply', 'tvFollow', 'aiReview', 'itemAutoMatch', 'metaEnrich', 'tmdbIngest']

async function main() {
  const login = await fetch(BASE + '/user/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) }).then(r => r.json())
  token = login.data.token

  const jobs = (await api('GET', '/cron/jobs?size=200'))?.data?.records || []
  // 全表重复诊断
  const byType: Record<string, number> = {}
  for (const j of jobs) byType[j.type] = (byType[j.type] || 0) + 1
  console.log('行数>1 的类型:', Object.entries(byType).filter(([, n]) => n > 1))

  for (const type of SWITCHED) {
    const enabled = jobs.filter(j => j.type === type && j.enabled)
    // 该类型只应保留 workflowTrigger 的启用行；原任务行全部停用
    for (const j of enabled.filter(j => j.type !== 'workflowTrigger')) {
      const r = await api('POST', `/cron/jobs/${j.id}/stop`)
      console.log(`${r?.success ? 'STOP' : 'FAIL'} ${type} ${j.id} ${j.name.slice(0, 24)}`)
    }
  }

  // 复核：已切换类型除 workflowTrigger 外应无启用行
  const after = (await api('GET', '/cron/jobs?size=200'))?.data?.records || []
  const leftover = after.filter(j => SWITCHED.includes(j.type) && j.type !== 'workflowTrigger' && j.enabled)
  console.log(leftover.length ? `FAIL 仍有 ${leftover.length} 行未停用` : 'PASS 已切换类型全部只剩工作流触发在启用')
}
main()
