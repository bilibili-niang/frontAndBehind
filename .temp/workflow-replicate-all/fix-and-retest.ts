/** 修复三个定义 + 复测（alertCheck 映射 / aiReview 换批量节点 / tmdbIngest skipped 字段） */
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
  const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(keyword)}&size=50`)
  return (list.body?.data?.records || []).find(r => r.name.startsWith(keyword)) ?? null
}
async function runAndPoll(definitionId: number, maxSec: number) {
  const run = await api('POST', '/workflow/run', { definitionId, input: {} })
  const runId = run.body?.data?.runId
  if (!Number.isInteger(runId)) return { status: 'trigger-failed: ' + run.body?.msg, steps: [] as any[] }
  let data: any = null
  for (let i = 0; i < maxSec / 2; i++) {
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

  // 1. alertCheck 定义：output 映射改走 message（无告警时 data=null，字段可能缺）
  {
    const def = await findDefinition('管线告警巡检（alertCheck）')
    const out = def.nodes.find((n: any) => n.type === 'output')
    out.config.mapping = 'message={{a.message}}'
    const upd = await api('POST', '/workflow/update', { id: def.id, name: def.name, description: def.description, nodes: def.nodes, edges: def.edges })
    ok('alertCheck 定义映射已修', upd.body?.success === true, upd.body?.msg)
    const r = await runAndPoll(def.id, 120)
    ok('alertCheck 实跑 success', r.status === 'success' && r.steps.some(s => s.nodeType === 'alertCheck' && s.status === 'success'), { status: r.status, error: r.error })
  }

  // 2. aiReview 定义：换 aiReviewBatch 节点（无 ids，seed 同参 engine=code/limit=20）
  {
    const def = await findDefinition('AI 资源审查（aiReview）')
    def.nodes = def.nodes.map((n: any) =>
      n.type === 'aiReview' ? { ...n, type: 'aiReviewBatch', name: 'AI 审查批次', config: { engine: 'code', limit: 20 } } : n
    )
    const upd = await api('POST', '/workflow/update', { id: def.id, name: def.name, description: def.description, nodes: def.nodes, edges: def.edges })
    ok('aiReview 定义已切 aiReviewBatch 节点', upd.body?.success === true, upd.body?.msg)
    const r = await runAndPoll(def.id, 240)
    ok('aiReview 实跑 success', r.status === 'success' && r.steps.some(s => s.nodeType === 'aiReviewBatch' && s.status === 'success'), { status: r.status, error: r.error, nodes: r.steps.map(s => `${s.nodeType}:${s.status}`).join(',') })
  }

  // 3. tmdbIngest 定义复测（节点已补 skipped:false）
  {
    const def = await findDefinition('TMDB 片单收录（tmdbIngest）')
    const r = await runAndPoll(def.id, 600)
    ok('tmdbIngest 实跑 success', r.status === 'success' && r.steps.some(s => s.nodeType === 'tmdbIngestRound' && s.status === 'success'), { status: r.status, error: r.error })
  }

  // 4. seoCollectUrls：带生产 env 只读验证（PUBLIC_BASE_URL 仅生产 .env 有，属 dev 环境限制）
  {
    const { execSync } = await import('node:child_process')
    const out = execSync('cross-env NODE_ENV=production dotenv -e .env -- npx tsx ../../../.temp/workflow-replicate-all/probe-seo.ts 2>&1 || true', { cwd: process.cwd(), shell: 'cmd.exe', encoding: 'utf8' })
    ok('seoCollectUrls 带生产 env 只读验证（详见脚本输出）', /PASS/.test(out), out.slice(0, 200))
    console.log(out.slice(0, 600))
  }

  console.log('\n===== 修复复测结果 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}
main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
