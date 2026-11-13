/** 触发 def33 并观察 metaEnrichOne 是否真实执行 */
const API = 'https://api.fight4beauty.com'
async function api<T>(p: string, token: string | null, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${p}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const j = (await res.json()) as { success: boolean; msg?: string; data?: T }
  if (!j.success) throw new Error(`${p}: ${j.msg || res.status}`)
  return j.data as T
}
async function main() {
  const { token } = await api<{ token: string }>('/api/user/login', null, { userName: 'icestone', password: 'icestone233' })
  const run = await api<{ runId: number }>('/api/workflow/run', token, { definitionId: 33, input: {} })
  console.log('已触发 runId =', run.runId)
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 15000))
    const d = await api<{ status: string; error: string | null; steps: Array<{ nodeType: string; status: string; output?: any }> }>(
      `/api/workflow/run/detail?id=${run.runId}`, token)
    const brief = d.steps.map(s => `${s.nodeType}:${s.status}`).join(' ')
    console.log(`[${(i + 1) * 15}s] ${d.status} | ${brief}`)
    if (d.status !== 'running') {
      const fe = d.steps.find(s => s.nodeType === 'forEach')
      console.log('forEach output =', JSON.stringify(fe?.output)?.slice(0, 300))
      if (d.error) console.log('error =', d.error)
      break
    }
  }
}
main().then(() => process.exit(0)).catch(e => { console.error('失败:', e.message); process.exit(1) })
