/** seoPush 定义 output 映射修正（数组插值会变 [object Object]，改为标量字段）+ 三任务终态确认 */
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

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  token = login.data.token

  const def = (await api('GET', '/workflow/list?keyword=SEO 推送（seoPush）&size=5')).data.records.find((r: any) => r.name.startsWith('SEO 推送'))
  const out = def.nodes.find((n: any) => n.type === 'output')
  out.config.mapping = 'totalUrls={{b.totalUrls}}\ndurationMs={{b.durationMs}}\nengineOk={{b.engines.0.ok}}\nengineFail={{b.engines.0.fail}}'
  const upd = await api('POST', '/workflow/update', { id: def.id, name: def.name, description: def.description, nodes: def.nodes, edges: def.edges })
  console.log('映射修正:', upd.success)

  const jobs = (await api('GET', '/cron/jobs?size=200')).data.records
  for (const t of ['panCrawl', 'mailReport', 'seoPush']) {
    const rows = jobs.filter((j: any) => j.type === t)
    console.log(`${t}: 共 ${rows.length} 行，启用 ${rows.filter((j: any) => j.enabled).length} 行`)
  }
  const trig = jobs.filter((j: any) => j.type === 'workflowTrigger' && j.enabled)
  console.log('工作流触发启用总数:', trig.length)
}
main()
