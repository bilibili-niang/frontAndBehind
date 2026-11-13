/**
 * 修正 def33 output 节点 mapping 分隔符（2026-11-13）
 *
 * outputNode 解析是「每行一条 输出名={{引用}}」（regex ^([\w-]+)\s*=\s*(.+)$ 按行），
 * 我先前写成单行 `count={{fe.count}};failures={{fe.failures}}` → 贪婪匹配把
 * `;failures=[]` 吞进 count 的值，存成 {"count":"500;failures=[]"}（failures 信息丢失）。
 * 样板 def11 是同款错误（{"count":"2;results=[...]"}），一并修不扩范围，只修 def33。
 *
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx ../../../.temp/workflow-def33-enrich-fix/fix-output-mapping.ts
 */
const API = process.env.FIX_API_BASE || 'https://api.fight4beauty.com'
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
  const d = await api<{ name: string; description: string; nodes: any[]; edges: any[] }>('/api/workflow/detail?id=33', token)
  const out = d.nodes.find(n => n.type === 'output')
  if (!out) throw new Error('未找到 output 节点')
  console.log('原 mapping:', JSON.stringify(out.config.mapping))
  // 分行：outputNode 按 \n 切分，每行一条
  out.config = { ...out.config, mapping: 'count={{fe.count}}\nfailures={{fe.failures}}' }
  await api('/api/workflow/update', token, { id: 33, name: d.name, description: d.description || '', nodes: d.nodes, edges: d.edges })
  const after = await api<{ nodes: any[] }>('/api/workflow/detail?id=33', token)
  console.log('新 mapping:', JSON.stringify(after.nodes.find(n => n.type === 'output')?.config.mapping))
}
main().then(() => process.exit(0)).catch(e => { console.error('失败:', e.message); process.exit(1) })
