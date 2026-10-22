/** 生产环境验证 seoCollectUrls（PUBLIC_BASE_URL 仅生产配置）：临时探针定义跑一次即删 */
const BASE = 'https://api.fight4beauty.com/api'

async function main() {
  const login = await fetch(BASE + '/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' })
  }).then(r => r.json())
  if (!login?.success) {
    console.log('FAIL 登录生产失败', login?.msg)
    process.exit(1)
  }
  const token = login.data.token
  const api = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    return res.json().catch(() => null)
  }
  const name = `zz-probe-seoCollectUrls ${Date.now()}`
  const create = await api('POST', '/workflow/create', {
    name,
    description: '临时探针：验证 seoCollectUrls（跑完即删）',
    nodes: [
      { id: 'start', type: 'start', name: '开始', position: { x: 0, y: 0 }, config: {} },
      { id: 'a', type: 'seoCollectUrls', name: '收集URL', position: { x: 180, y: 0 }, config: {} },
      { id: 'out', type: 'output', name: '输出', position: { x: 360, y: 0 }, config: { mapping: 'count={{a.count}}\nsample={{a.urls.0}}' } }
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'a' },
      { id: 'e2', source: 'a', target: 'out' }
    ]
  })
  const id = create?.data?.id
  if (!id) {
    console.log('FAIL 创建探针失败（生产节点可能未部署到位）', create?.msg)
    process.exit(1)
  }
  const run = await api('POST', '/workflow/run', { definitionId: id, input: {} })
  const runId = run?.data?.runId
  let data: any = null
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000))
    data = (await api('GET', `/workflow/run/detail?runId=${runId}`))?.data
    if (data?.status && data.status !== 'running') break
  }
  const step = (data?.steps || []).find((s: any) => s.nodeType === 'seoCollectUrls')
  const count = step?.output?.count
  await api('POST', '/workflow/delete', { id })
  if (data?.status === 'success' && count > 1000) {
    console.log(`PASS 生产 seoCollectUrls count=${count} sample=${step.output.urls?.[0]}`)
  } else {
    console.log('FAIL', JSON.stringify({ status: data?.status, count, error: data?.error }))
    process.exit(1)
  }
}
main()
