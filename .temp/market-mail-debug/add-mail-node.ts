/**
 * 给工作流 40（市场情报研判-科技）/ 41（市场情报研判-国债&红利低波）编排 mailSend 邮件节点。
 * 位置：研判落库(save) 之后 → output 之前；htmlVar 模式引用 {{llm.json.html}}（LLM 研判正文）；
 * subject 固定文案区分方向；to 缺省走 cron_config mail_report_config 默认收件人。
 * 流程：登录 → 读 detail → 组装新 graph → update → 回读验证。
 * 幂等：检测到已有 mailSend 节点则跳过该工作流。
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-mail-debug\add-mail-node.ts
 * （要求 dev 后端 3279 在跑；该后端连生产库，更新即生产生效）
 */
const BASE = 'http://localhost:3279'

const SUBJECTS: Record<number, string> = {
  40: '科技板块市场情报研判',
  41: '国债&红利低波市场情报研判'
}

async function api(path: string, body?: any, token?: string) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token, 'Blade-Auth': token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json()
  if (!json.success) throw new Error(`${path} 失败: ${json.msg}`)
  return json.data
}

async function main() {
  const login = await api('/api/user/login', { userName: 'icestone', password: 'icestone233' })
  const token = login.token

  for (const id of [40, 41]) {
    const def = await api(`/api/workflow/detail?id=${id}`, undefined, token)
    const nodes: any[] = def.nodes || []
    const edges: any[] = def.edges || []

    if (nodes.some(n => n.type === 'mailSend')) {
      console.log(`#${id} ${def.name}: 已有 mailSend 节点，跳过`)
      continue
    }
    const saveNode = nodes.find(n => n.id === 'save')
    const outputNode = nodes.find(n => n.type === 'output')
    if (!saveNode || !outputNode) throw new Error(`#${id} 找不到 save/output 节点`)

    // 邮件节点放在 save 与 output 连线中点附近
    const mailNode = {
      id: 'mail',
      name: '邮件推送',
      type: 'mailSend',
      config: {
        subject: SUBJECTS[id],
        contentMode: 'htmlVar',
        html: '{{llm.json.html}}'
      },
      position: {
        x: (saveNode.position?.x + outputNode.position?.x) / 2,
        y: (saveNode.position?.y + outputNode.position?.y) / 2
      }
    }

    // save→output 改为 save→mail→output
    const newEdges = edges
      .filter(e => !(e.source === 'save' && e.target === outputNode.id))
      .concat([
        { id: 'e_mail_in', source: 'save', target: 'mail' },
        { id: 'e_mail_out', source: 'mail', target: outputNode.id }
      ])
    const newNodes = nodes.concat([mailNode])

    await api('/api/workflow/update', { id, name: def.name, description: def.description, nodes: newNodes, edges: newEdges, settings: def.settings, enabled: def.enabled }, token)

    // 回读验证
    const verify = await api(`/api/workflow/detail?id=${id}`, undefined, token)
    const hasMail = (verify.nodes || []).some(n => n.id === 'mail' && n.type === 'mailSend')
    const edgeOk = (verify.edges || []).some(e => e.source === 'save' && e.target === 'mail') && (verify.edges || []).some(e => e.source === 'mail' && e.target === outputNode.id)
    console.log(`#${id} ${def.name}: 邮件节点编排完成 mail节点=${hasMail} 连线save→mail→output=${edgeOk}`)
  }
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
