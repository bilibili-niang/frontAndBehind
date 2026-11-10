/** 临时验证：查询 run 5709/5710 状态与步骤输出（用完即删） */
const BASE = 'http://localhost:3279'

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
  const t = login.token
  for (const runId of process.argv[2] ? [Number(process.argv[2])] : [5709, 5710]) {
    const d = await api('/api/workflow/run/detail?runId=' + runId, undefined, t)
    const run: any = d.run ?? d
    console.log('run', runId, 'status:', run.status)
    for (const s of d.steps || []) {
      if (s.status === 'failed' || s.status === 'error') console.log('  - FAILED RAW:', JSON.stringify(s).slice(0, 800))
      else console.log('  -', s.nodeId, s.status, JSON.stringify(s.output ?? {}).slice(0, 200))
    }
  }
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
