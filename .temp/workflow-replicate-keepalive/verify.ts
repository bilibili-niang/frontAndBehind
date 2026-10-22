/**
 * 「夸克 Cookie 保活」定时任务 1:1 工作流复刻——构建 + 验证脚本（2026-10-22）
 *
 * 步骤：
 *  1. 登录 dev 后端（icestone，AGENTS §0 调试账号）
 *  2. 断言 node-types 已注册 quarkKeepAlive 方法节点（后端 nodemon 热载验证）
 *  3. 创建工作流定义：start → quarkKeepAlive（方法节点）→ output（映射 ok/memberType）
 *  4. 手动触发 run → 轮询 run/detail 到终态 → 断言 success 且步骤输出 ok=true
 *  5. 对齐验证：立即执行原 QuarkKeepAliveJob（cron/jobs/:id/execute）→ 比对两者语义
 *  6. 创建 workflowTrigger 定时任务（interval 1440 分钟，1:1 对齐原 job 调度）
 *
 * Env: WF_BASE（默认 http://127.0.0.1:3279/api）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/workflow-replicate-keepalive/verify.ts
 */
const BASE = process.env.WF_BASE || 'http://127.0.0.1:3279/api'

const results: string[] = []
function ok(name: string, cond: boolean, extra?: unknown) {
  const suffix = cond ? '' : '  ' + JSON.stringify(extra)
  results.push((cond ? 'PASS  ' : 'FAIL  ') + name + suffix)
}

let token = ''
async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const json = await res.json().catch(() => null)
  return { status: res.status, body: json as any }
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function main() {
  // 1. 登录
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录 icestone', login.body?.success === true, login.body?.msg)
  token = login.body?.data?.token || ''

  // 2. 节点注册验证
  const types = await api('GET', '/workflow/node-types')
  const kaType = (types.body?.data || []).find((t: any) => t.type === 'quarkKeepAlive')
  ok('node-types 已注册 quarkKeepAlive 方法节点', !!kaType, types.body?.msg)
  ok('方法节点 configSchema 为空（无入参，cookie 单一数据源在 cron_config）', kaType?.configSchema?.length === 0, kaType?.configSchema)

  // 3. 创建定义（1:1 复刻：start → 方法节点 → output）；幂等：已存在则复用
  const NAME_PREFIX = '夸克 Cookie 保活（工作流 1:1 复刻）'
  const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(NAME_PREFIX)}&size=50`)
  const existed = (list.body?.data?.records || []).find((r: any) => r.name.startsWith(NAME_PREFIX))
  let definitionId: number | undefined = existed?.id
  ok('工作流定义存在（复用或新建）', true, `definitionId=${definitionId ?? '（将新建）'}`)
  const create = existed
    ? { body: { success: true, data: existed } }
    : await api('POST', '/workflow/create', {
    name: `夸克 Cookie 保活（工作流 1:1 复刻）${Date.now()}`,
    description: '1:1 复刻 QuarkKeepAliveJob：keepAliveCookie() 滑动续期；ok=false 时由下游 condition/notify 扩展告警。调度经 workflowTrigger 定时任务（interval 1440 分钟，同原 job）',
    nodes: [
      { id: 'start', type: 'start', name: '开始', position: { x: 80, y: 200 }, config: {} },
      { id: 'keepalive', type: 'quarkKeepAlive', name: '夸克 Cookie 保活', position: { x: 360, y: 200 }, config: {} },
      { id: 'done', type: 'output', name: '输出结果', position: { x: 640, y: 200 }, config: { mapping: 'ok={{keepalive.ok}}\nmemberType={{keepalive.memberType}}' } }
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'keepalive' },
      { id: 'e2', source: 'keepalive', target: 'done' }
    ]
  })
  definitionId = create.body?.data?.id ?? definitionId
  ok('创建工作流定义', create.body?.success === true && Number.isInteger(definitionId), create.body?.msg)

  // 4. 触发运行并轮询终态
  const run = await api('POST', '/workflow/run', { definitionId, input: {} })
  const runId = run.body?.data?.runId
  ok('触发运行（秒回 runId）', run.body?.success === true && Number.isInteger(runId), run.body?.msg)

  let detail: any = null
  for (let i = 0; i < 20; i++) {
    await sleep(1500)
    detail = (await api('GET', `/workflow/run/detail?runId=${runId}`)).body?.data
    if (detail?.status && detail.status !== 'running') break
  }
  ok('运行终态 success', detail?.status === 'success', { status: detail?.status, error: detail?.error })
  const kaStep = (detail?.steps || []).find((s: any) => s.nodeType === 'quarkKeepAlive')
  ok('方法节点步骤存在且成功', !!kaStep && kaStep.status === 'success', kaStep)
  ok('方法节点输出 ok=true', kaStep?.output?.ok === true, kaStep?.output)
  const outStep = (detail?.steps || []).find((s: any) => s.nodeType === 'output')
  ok('output 节点映射透传 { ok, memberType }（插值字符串契约）', outStep?.output?.ok === true || outStep?.output?.ok === 'true', outStep?.output)

  // 5. 对齐验证：立即执行原 job，比对语义
  const jobs = await api('GET', '/cron/jobs?type=quarkKeepAlive&size=50')
  const originJob = (jobs.body?.data?.records || []).find((j: any) => j.type === 'quarkKeepAlive')
  ok('原 quarkKeepAlive 定时任务存在', !!originJob, jobs.body?.msg)
  if (originJob) {
    const exec = await api('POST', `/cron/jobs/${originJob.id}/execute`)
    ok('原任务立即执行触发', exec.body?.success === true, exec.body?.msg)
    // 轮询最近 5 条日志找 success 终态行（execute 的「开始执行」行与结果行分离，取最新可能还是 running）
    let doneLog: any = null
    for (let i = 0; i < 15; i++) {
      await sleep(2000)
      const logs = await api('GET', `/cron/jobs/${originJob.id}/logs?current=1&size=5`)
      const recs = logs.body?.data?.records || []
      doneLog = recs.find((l: any) => l.status === 'success' || l.status === 'failed')
      if (doneLog) break
    }
    ok('原任务执行完成（最近日志含终态行）', !!doneLog, doneLog?.message)
    const jobMemberOk = (doneLog?.result as any)?.ok === true || String(doneLog?.message || '').includes('保活成功')
    ok('原任务保活成功（与工作流语义对齐）', jobMemberOk, { message: doneLog?.message, result: doneLog?.result })
  }

  // 6. 定时挂接：workflowTrigger 定时任务（1:1 对齐原 job 的 interval 1440 分钟）
  const cronList = await api('GET', '/cron/jobs?type=workflowTrigger&size=100')
  const existedCron = (cronList.body?.data?.records || []).find(
    (j: any) => j.config?.definitionId === definitionId && j.name.startsWith('夸克保活工作流定时触发')
  )
  const cronCreate = existedCron
    ? { body: { success: true, data: existedCron } }
    : await api('POST', '/cron/jobs', {
    name: `夸克保活工作流定时触发 ${Date.now()}`,
    type: 'workflowTrigger',
    description: '1:1 复刻原 quarkKeepAlive 调度（每日 interval 1440 分钟触发工作流定义 ' + definitionId + '）',
    scheduleType: 'interval',
    intervalValue: 1440,
    intervalUnit: 'minute',
    config: { definitionId },
    enabled: true
  })
  ok('创建 workflowTrigger 定时任务（挂接每日调度）', cronCreate.body?.success === true, cronCreate.body?.msg)

  console.log('\n===== 结果汇总 =====')
  console.log(results.join('\n'))
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  console.log(`definitionId=${definitionId} runId=${runId}`)
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
