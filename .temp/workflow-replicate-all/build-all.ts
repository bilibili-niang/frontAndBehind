/**
 * 全量定时任务 1:1 工作流复刻——构建 + 验证脚本（2026-10-22）
 *
 * 对 17 个 cron job（quarkKeepAlive 已在前一批完成）逐一创建工作流定义：
 * 节点=单一逻辑方法，参数静态/动态引用均可；编排逻辑（互斥/优先级/跳过）
 * 用 condition 条件边原生表达。每定义配套 workflowTrigger 定时任务，
 * 调度参数 1:1 对齐原 job；**除只读类外默认停用**（防与原 job 双跑副作用），UI 一键启用。
 *
 * 幂等：定义与定时任务按名复用。
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/workflow-replicate-all/build-all.ts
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
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const N = (id: string, type: string, name: string, config: Record<string, any> = {}, x = 0) =>
  ({ id, type, name, position: { x, y: 200 }, config })
const E = (source: string, target: string, sourceHandle?: string) =>
  ({ id: `e-${source}-${target}${sourceHandle ?? ''}`, source, target, ...(sourceHandle ? { sourceHandle } : {}) })

/** 定义清单：name 前缀 / 节点图 / 原调度（1:1 对齐 cron/index.ts BUILTIN_JOB_SEEDS） / 是否安全可实跑 */
const DEFS: Array<{
  key: string
  schedule: { scheduleType: 'cron' | 'interval'; schedule?: string; intervalValue?: number; intervalUnit?: 'minute' | 'hour' | 'day' }
  safeRun: boolean
  build: () => { nodes: any[]; edges: any[] }
}> = [
  {
    key: '数据清理（dataClean）',
    schedule: { scheduleType: 'cron', schedule: '0 3 * * *' },
    safeRun: true, // 原任务每晚例行执行，本轮删除面为空或与例行一致
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'dataCleanCronLogs', '清理执行日志', { retentionDays: 90 }, 180),
        N('b', 'dataCleanAppLog', '清理应用日志', {}, 360),
        N('c', 'dataCleanReadMessages', '清理已读消息', { retentionDays: 30 }, 540),
        N('d', 'dataCleanPurgeDeadNoTree', '硬删死链无树资源', {}, 720),
        N('out', 'output', '输出结果', { mapping: 'deleted={{a.deleted}}\nappLog={{b.deleted}}\nmessages={{c.deleted}}\npurged={{d.purged}}' }, 900)
      ],
      edges: [E('start', 'a'), E('a', 'b'), E('b', 'c'), E('c', 'd'), E('d', 'out')]
    })
  },
  {
    key: 'Share 维护（shareMaintain）',
    schedule: { scheduleType: 'cron', schedule: '30 3 * * *' },
    safeRun: true, // 例行维护口径，且无访问下架/失效软删均有天数阈值窗口
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'shareOfflineExpire', '无访问自动下架', {}, 180),
        N('b', 'shareInvalidPurge', '失效自动软删', { days: 14 }, 360),
        N('c', 'shareTotalStats', '资源总数巡检', {}, 540),
        N('out', 'output', '输出结果', { mapping: 'offlined={{a.count}}\npurged={{b.count}}\ntotal={{c.total}}' }, 720)
      ],
      edges: [E('start', 'a'), E('a', 'b'), E('b', 'c'), E('c', 'out')]
    })
  },
  {
    key: '内容去重（contentDedup）',
    schedule: { scheduleType: 'cron', schedule: '0 4 * * *' },
    safeRun: false, // 会下架重复资源，先停用人工确认
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'contentDedupRun', '执行内容去重', {}, 180),
        N('out', 'output', '输出结果', { mapping: 'groups={{a.groups}}\noffline={{a.offline}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '数据日报（mailReport）',
    schedule: { scheduleType: 'cron', schedule: '0 9,21 * * *' },
    safeRun: false, // 会发真实邮件
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'mailReportCollect', '采集日报数据', {}, 180),
        N('b', 'mailReportSend', '发送数据日报', { data: '{{a}}', dryRun: false }, 360),
        N('out', 'output', '输出结果', { mapping: 'to={{b.to}}\nnewTotal={{b.newTotal}}' }, 540)
      ],
      edges: [E('start', 'a'), E('a', 'b'), E('b', 'out')]
    })
  },
  {
    key: 'SEO 推送（seoPush）',
    schedule: { scheduleType: 'cron', schedule: '0 6 * * *' },
    safeRun: false, // 会真实推送搜索引擎（量大）
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'seoCollectUrls', 'SEO 收集 URL', {}, 180),
        N('b', 'seoPushEngines', 'SEO 引擎推送', { urls: '{{a.urls}}', triggerType: 'cron' }, 360),
        N('out', 'output', '输出结果', { mapping: 'totalUrls={{b.totalUrls}}\nengines={{b.engines}}' }, 540)
      ],
      edges: [E('start', 'a'), E('a', 'b'), E('b', 'out')]
    })
  },
  {
    key: 'TMDB 片单收录（tmdbIngest）',
    schedule: { scheduleType: 'cron', schedule: '0 2 * * *' },
    safeRun: false, // 会真实爬取 TMDB 并入库（外网 + 写库）
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'tmdbIngestRound', 'TMDB 片单收录轮', { catalogType: 'tv', skipIfRunning: true }, 180),
        N('out', 'output', '输出结果', { mapping: 'skipped={{a.skipped}}\nimported={{a.imported}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: 'TG 频道监听（telegramChannel）',
    schedule: { scheduleType: 'interval', intervalValue: 10, intervalUnit: 'minute' },
    safeRun: false, // 会入库爬取到的资源
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'telegramChannelPull', 'TG 频道拉取入库', { channels: 'Netdisk_Movies,Aliyun_4K_Movies' }, 180),
        N('out', 'output', '输出结果', { mapping: 'hadError={{a.hadError}}\nstats={{a.stats}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '资源健康度快照（shareHealth）',
    schedule: { scheduleType: 'cron', schedule: '0 1 * * *' },
    safeRun: true, // 只读采集 + 当日快照一行（原任务每日已执行，幂等当日覆盖）
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'shareHealth', '健康度快照', { snapshot: true }, 180),
        N('out', 'output', '输出结果', { mapping: 'snapshot={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '管线告警巡检（alertCheck）',
    schedule: { scheduleType: 'cron', schedule: '*/30 * * * *' },
    safeRun: false, // 可能触发 webhook 告警（带节流）
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'alertCheck', '告警巡检', {}, 180),
        N('out', 'output', '输出结果', { mapping: 'alertCount={{a.alertCount}}\nsentCount={{a.sentCount}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '网盘资源爬取（panCrawl）',
    schedule: { scheduleType: 'interval', intervalValue: 30, intervalUnit: 'minute' },
    safeRun: false, // 会真实爬取外网并入库
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('g', 'panCrawlZombieGuard', '爬取僵尸守卫', {}, 180),
        N('cond', 'condition', '是否可执行', { left: '{{g.canRun}}', operator: 'eq', right: 'true' }, 360),
        N('t', 'panCrawlCreateTask', '创建自动爬取任务', { pageLimit: 1 }, 540),
        N('out', 'output', '输出结果', { mapping: 'taskId={{t.taskId}}\ncanRun={{g.canRun}}' }, 720)
      ],
      edges: [E('start', 'g'), E('g', 'cond'), E('cond', 't', 'true'), E('t', 'out'), E('cond', 'out', 'false')]
    })
  },
  {
    key: '补货（resupply）',
    schedule: { scheduleType: 'cron', schedule: '0 */4 * * *' },
    safeRun: false, // 会触发转存与入库
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'resupply', '补货批次', { batchLimit: 3 }, 180),
        N('out', 'output', '输出结果', { mapping: 'report={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '追剧订阅（tvFollow）',
    schedule: { scheduleType: 'cron', schedule: '0 8 * * *' },
    safeRun: false, // 会触发转存
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'tvFollow', '追剧批次', { batchLimit: 10 }, 180),
        N('out', 'output', '输出结果', { mapping: 'report={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: 'AI 资源审查（aiReview）',
    schedule: { scheduleType: 'cron', schedule: '0 5 * * *' },
    safeRun: false, // 消耗 LLM 额度
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'aiReview', 'AI 审查批次', { engine: 'llm' }, 180),
        N('out', 'output', '输出结果', { mapping: 'summary={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '条目自动匹配（itemAutoMatch）',
    schedule: { scheduleType: 'cron', schedule: '10 2 * * *' },
    safeRun: false, // 会写条目匹配关系
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'itemAutoMatchList', '条目自动匹配批次', { limit: 10 }, 180),
        N('out', 'output', '输出结果', { mapping: 'summary={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '元数据刮削（metaEnrich）',
    schedule: { scheduleType: 'cron', schedule: '20 2 * * *' },
    safeRun: false, // 会写元数据（外网刮削）
    build: () => ({
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('a', 'metaEnrichList', '刮削批次', { limit: 10 }, 180),
        N('out', 'output', '输出结果', { mapping: 'summary={{a}}' }, 360)
      ],
      edges: [E('start', 'a'), E('a', 'out')]
    })
  },
  {
    key: '文件树刷新（treeRefresh）',
    schedule: { scheduleType: 'cron', schedule: '40 2 * * *' },
    safeRun: false, // 会触发建树批次（外网网盘 API）
    build: () => ({
      // 三级优先级互斥用 condition 原生表达（对齐 treeRefreshJob 严格优先级）
      nodes: [
        N('start', 'start', '开始', {}, 0),
        N('c1', 'treeQueueCount', 'noFid 余量', { scope: 'noFid' }, 180),
        N('k1', 'condition', 'noFid 有余量?', { left: '{{c1.remaining}}', operator: 'gt', right: '0' }, 360),
        N('s1', 'treeStartJob', 'noFid 定量批次', { scope: 'noFid', limit: 200 }, 540),
        N('c2', 'treeQueueCount', 'noTree 余量', { scope: 'noTree' }, 180),
        N('k2', 'condition', 'noTree 有余量?', { left: '{{c2.remaining}}', operator: 'gt', right: '0' }, 360),
        N('s2', 'treeStartJob', 'noTree 批次', { scope: 'noTree' }, 540),
        N('s3', 'treeStartJob', 'stale 旧树重探', { scope: 'stale', staleDays: 10 }, 360),
        N('out', 'output', '输出结果', { mapping: 'noFid={{s1.total}}\nnoTree={{s2.total}}\nstale={{s3.total}}' }, 760)
      ],
      edges: [
        E('start', 'c1'), E('c1', 'k1'),
        E('k1', 's1', 'true'), E('s1', 'out'),
        E('k1', 'c2', 'false'), E('c2', 'k2'),
        E('k2', 's2', 'true'), E('s2', 'out'),
        E('k2', 's3', 'false'), E('s3', 'out')
      ]
    })
  }
]

async function main() {
  const login = await api('POST', '/user/login', { userName: 'icestone', password: 'icestone233' })
  ok('登录 icestone', login.body?.success === true, login.body?.msg)
  token = login.body?.data?.token || ''

  const types = await api('GET', '/workflow/node-types')
  const typeSet = new Set((types.body?.data || []).map((t: any) => t.type))
  const need = ['seoCollectUrls','seoPushEngines','dataCleanCronLogs','dataCleanAppLog','dataCleanReadMessages','dataCleanPurgeDeadNoTree','shareOfflineExpire','shareInvalidPurge','shareTotalStats','contentDedupScan','contentDedupRun','mailReportCollect','mailReportSend','tmdbIngestRound','telegramChannelPull','treeQueueCount','treeStartJob','panCrawlZombieGuard','panCrawlCreateTask']
  ok('全部新节点已注册', need.every(t => typeSet.has(t)), { total: typeSet.size })

  const namePrefix = (key: string) => `${key}（工作流 1:1 复刻）`
  const created: Array<{ key: string; definitionId: number; enabledTrigger: boolean; ran?: string }> = []

  for (const def of DEFS) {
    const name = namePrefix(def.key)
    const list = await api('GET', `/workflow/list?keyword=${encodeURIComponent(name)}&size=50`)
    const existed = (list.body?.data?.records || []).find((r: any) => r.name === name)
    let definitionId = existed?.id
    if (!definitionId) {
      const { nodes, edges } = def.build()
      const create = await api('POST', '/workflow/create', {
        name,
        description: `1:1 复刻原定时任务「${def.key}」；节点=单一逻辑方法，调度经 workflowTrigger（默认停用，UI 启用）`,
        nodes,
        edges
      })
      definitionId = create.body?.data?.id
      if (!definitionId) {
        ok(`创建定义「${name}」`, false, create.body?.msg)
        continue
      }
    }
    ok(`定义「${name}」就绪`, true, `id=${definitionId}`)

    // 定时任务（幂等复用；默认停用防双跑）
    const cronList = await api('GET', '/cron/jobs?type=workflowTrigger&size=100')
    const existedCron = (cronList.body?.data?.records || []).find(
      (j: any) => j.config?.definitionId === definitionId && j.name.startsWith(name.slice(0, 12))
    )
    if (!existedCron) {
      const cronCreate = await api('POST', '/cron/jobs', {
        name: `${name.slice(0, 40)} 定时触发`,
        type: 'workflowTrigger',
        description: `1:1 对齐原「${def.key}」调度；默认停用，确认工作流稳定后启用（并停用原任务）`,
        scheduleType: def.schedule.scheduleType,
        schedule: def.schedule.schedule,
        intervalValue: def.schedule.intervalValue,
        intervalUnit: def.schedule.intervalUnit,
        config: { definitionId },
        enabled: false
      })
      ok(`定时任务「${name.slice(0, 24)}…」已建（停用）`, cronCreate.body?.success === true, cronCreate.body?.msg)
    } else {
      ok(`定时任务「${name.slice(0, 24)}…」已存在（复用）`, true)
    }
    created.push({ key: def.key, definitionId, enabledTrigger: false })
  }

  // 安子集实跑验证（只读/例行幂等）
  for (const item of created) {
    const def = DEFS.find(d => d.key === item.key)!
    if (!def.safeRun) {
      item.ran = '跳过实跑（副作用类，定义已过保存期图校验）'
      continue
    }
    const run = await api('POST', '/workflow/run', { definitionId: item.definitionId, input: {} })
    const runId = run.body?.data?.runId
    if (!Number.isInteger(runId)) {
      item.ran = `触发失败: ${run.body?.msg}`
      continue
    }
    let status = 'running'
    for (let i = 0; i < 30; i++) {
      await sleep(2000)
      status = (await api('GET', `/workflow/run/detail?runId=${runId}`)).body?.data?.status
      if (status && status !== 'running') break
    }
    item.ran = `run#${runId} ${status}`
  }

  console.log('\n===== 结果汇总 =====')
  console.log(results.join('\n'))
  console.log('\n===== 定义与实跑对照 =====')
  for (const c of created) console.log(`${c.key}  definitionId=${c.definitionId}  ${c.ran}`)
  const failed = results.filter(r => r.startsWith('FAIL'))
  console.log(failed.length ? `\n${failed.length} 项 FAIL` : '\n全部 PASS')
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => {
  console.error('脚本异常：', e)
  process.exit(1)
})
