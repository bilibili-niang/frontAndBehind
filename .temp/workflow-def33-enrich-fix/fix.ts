/**
 * def33「元数据刮削」补 forEach 循环体（2026-11-13 生产修复）
 *
 * 背景：def33 是 metaEnrich job 的「1:1 复刻」，但复刻时丢了循环体——
 *   实际图：start → metaEnrichList → output   （只取队列，从不富化）
 *   样板11：start → metaEnrichList → forEach → output  （正确）
 * 后果：metaEnrichOne 近 7 天 0 次执行，刮削队列积压 3330 条不动；
 *       且日报「TMDB 刮削」取 metaEnrichList 的 count（派发量），恒显示派发却无产出。
 *
 * 关键口径（复刻以「实际生效行」为准，见 .docs/10-20 §P3）：
 * - 原 metaEnrich job 实际 config = { batchLimit: 1000 }，节奏 800ms/条
 * - 800ms 限速在 SequentialItemJob 基类（runJob 循环内 sleep），而工作流走的
 *   enrichOne 是原子化单条方法、**自己不限速** → 限速必须由 forEach.intervalMs 承担
 * - def33 现有 metaEnrichList limit=500 是复刻时已生效的行，本次不动（只补循环体，
 *   不顺手改批量=最小变更；500×2h 远超队列消化所需）
 * - onFailure=continue：单条失败不中断批次（对齐原 job 每条 try/catch）
 *
 * 走 POST /workflow/update 而非直写库：过 validateGraph（唯一 start/类型注册/无环），
 * 与管理后台保存同一条路径。
 *
 * 运行：
 *   cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx ../../../.temp/workflow-def33-enrich-fix/fix.ts
 * 可选：--dry 只打印不提交
 */
const API = process.env.FIX_API_BASE || 'https://api.fight4beauty.com'
const USER = process.env.FIX_API_USER || 'icestone'
const PASS = process.env.FIX_API_PASS || 'icestone233'
const DEF_ID = 33
const DRY = process.argv.includes('--dry')

interface AnyNode { id: string; type: string; name?: string; position: { x: number; y: number }; config: Record<string, any> }
interface AnyEdge { id: string; source: string; target: string; sourceHandle?: string | null }

async function api<T>(path: string, token: string | null, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const json = (await res.json()) as { success: boolean; msg?: string; data?: T }
  if (!json.success) throw new Error(`${path} 失败: ${json.msg || res.status}`)
  return json.data as T
}

async function main(): Promise<void> {
  // 1. 登录拿 token（生产真实管理员）
  const login = await api<{ token: string }>('/api/user/login', null, { userName: USER, password: PASS })
  const token = login.token
  console.log('[1] 登录成功')

  // 2. 取当前定义（保留 name/description/未动节点）
  const detail = await api<{ id: number; name: string; description: string; nodes: AnyNode[]; edges: AnyEdge[] }>(
    `/api/workflow/detail?id=${DEF_ID}`, token
  )
  const nodes: AnyNode[] = detail.nodes
  const edges: AnyEdge[] = detail.edges
  console.log(`[2] 当前 def${detail.id}「${detail.name}」节点:`, nodes.map(n => n.type).join(' -> '))

  if (nodes.some(n => n.type === 'forEach')) {
    console.log('已存在 forEach 节点，幂等跳过（无需修改）')
    return
  }
  const listNode = nodes.find(n => n.type === 'metaEnrichList')
  const outNode = nodes.find(n => n.type === 'output')
  const startNode = nodes.find(n => n.type === 'start')
  if (!listNode || !outNode || !startNode) throw new Error('节点结构与预期不符，中止（不猜）')

  // 3. 补 forEach：插在 metaEnrichList 与 output 之间
  const feNode: AnyNode = {
    id: 'fe',
    type: 'forEach',
    name: '逐条富化',
    position: { x: outNode.position.x, y: outNode.position.y },
    config: {
      source: `{{${listNode.id}.items}}`,
      body: [
        { id: 'en', name: '单条富化', type: 'metaEnrichOne', config: { row: '{{item}}' } }
      ],
      onFailure: 'continue',
      // 800ms = 原 SequentialItemJob.intervalMs（防源风控）；enrichOne 单条路径无内置限速
      intervalMs: 800
    }
  }
  outNode.position = { x: outNode.position.x + 180, y: outNode.position.y }
  // output 改引循环体结果：count（处理条数，标量）+ failures（失败明细，常态极小）
  outNode.config = { ...outNode.config, mapping: 'count={{fe.count}};failures={{fe.failures}}' }

  const newEdges: AnyEdge[] = [
    ...edges.filter(e => e.target !== outNode.id && e.source !== outNode.id),
    { id: `e-${listNode.id}-fe`, source: listNode.id, target: 'fe' },
    { id: `e-fe-${outNode.id}`, source: 'fe', target: outNode.id }
  ]
  const newNodes = [...nodes.filter(n => n.id !== outNode.id), feNode, outNode]

  console.log('[3] 修复后图:', newNodes.map(n => n.type).join(' -> '))
  console.log('[3] forEach 配置:', JSON.stringify(feNode.config))

  if (DRY) {
    console.log('--dry：仅打印，未提交')
    console.log(JSON.stringify({ name: detail.name, description: detail.description, nodes: newNodes, edges: newEdges }, null, 1))
    return
  }

  // 4. 提交（服务端 validateGraph 校验）
  const updated = await api<{ id: number }>(`/api/workflow/update`, token, {
    id: DEF_ID,
    name: detail.name,
    description: detail.description || '',
    nodes: newNodes,
    edges: newEdges
  })
  console.log(`[4] 已更新 def${updated.id}`)

  // 5. 回读确认
  const after = await api<{ nodes: AnyNode[]; edges: AnyEdge[] }>(`/api/workflow/detail?id=${DEF_ID}`, token)
  console.log('[5] 回读节点:', after.nodes.map(n => n.type).join(' -> '))
  console.log('[5] 回读连线:', after.edges.map(e => `${e.source}->${e.target}`).join(', '))
}

main().then(() => process.exit(0)).catch(e => { console.error('失败:', e.message); process.exit(1) })
