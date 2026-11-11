/**
 * 研判邮件重构接线（2026-11-11 需求 §2.5）：#40/#41 工作流三处改造
 *  1. llm 节点 prompt：删除 html 字段要求（原第 6 条改 + 删第 7 条）——排版收归代码模板
 *  2. llm 与 mailSend 之间插入 marketMailRender 节点（id='render'）
 *  3. mailSend 引用更新：html={{llm.json.html}} → {{render.html}}，subject → {{render.subject}}
 *
 * 幂等：已有 marketMailRender 节点的工作流只更新 prompt/引用，不重复插节点。
 * 运行（--dry 只打印不改）：
 * cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-mail-render.ts [--dry]
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)
const appRequire = createRequire(path.join(appDir, 'package.json'))
const dry = process.argv.includes('--dry')

const NEW_PROMPT = [
  '你是小资金（单笔几百到几千元）的谨慎投资助理，负责每日盘面研判。',
  '硬规则：',
  '1. 默认观望（hold）；没有明确强信号不买入，小额低频。',
  '2. action 只能是 buy / reduce / hold；conviction 只能是 high / medium / low。',
  '3. amountSuggestion 只允许 500 / 1000 / 2000 / 3000 之一；hold 时为 null。',
  '4. 对「关注标的」逐个给出结论：watchedFocus 数组，每项 {"symbol","name","conclusion"}。',
  '5. 红涨绿跌（A股口径）：changePct 为正即上涨。',
  '6. 只输出一个 JSON 对象，字段：action, amountSuggestion, conviction, watchedFocus, reasons, riskNotes。',
  '   reasons 写成 2~3 个短句（每句一个判断依据，按换行或分号分隔）。不要输出 html——邮件排版由系统模板负责。',
  '不要输出 JSON 以外的任何文字。'
].join('\n')

/** 边的端点键名适配（source/target 或 from/to，以首条边实际键为准） */
const endpointKeys = (sample: any) =>
  'source' in sample ? { src: 'source', dst: 'target' } : { src: 'from', dst: 'to' }

async function main() {
  const mysql = appRequire('mysql2/promise')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT),
    user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME
  })
  const [defs]: any[] = await conn.execute('SELECT id, name, nodes, edges FROM workflow_definition WHERE id IN (40, 41)')

  for (const d of defs) {
    const nodes = typeof d.nodes === 'string' ? JSON.parse(d.nodes) : d.nodes
    const edges = typeof d.edges === 'string' ? JSON.parse(d.edges) : d.edges
    const llm = nodes.find((n: any) => n.type === 'llm')
    const mail = nodes.find((n: any) => n.type === 'mailSend')
    if (!llm || !mail) { console.log(`#${d.id} ${d.name}：缺 llm/mailSend 节点，跳过`); continue }
    let render = nodes.find((n: any) => n.type === 'marketMailRender')

    console.log(`=== #${d.id} ${d.name} ===`)
    console.log('  llm.id=' + llm.id + '  mail.id=' + mail.id)
    console.log('  edges=' + JSON.stringify(edges))

    // 1. prompt 更新（幂等，无条件覆盖）
    llm.config = llm.config || {}
    llm.config.prompt = NEW_PROMPT

    // 2. 插入 render 节点（幂等）。插入点 = mail 的入边处（#40/#41 实际链路 save→mail，
    //    llm 输出经 save 中转；直接插 llm→mail 会给 mail 留双入边导致重复发信）
    if (!render) {
      render = {
        id: 'render',
        type: 'marketMailRender',
        name: '研判邮件渲染',
        config: { llmRef: `${llm.id}.json`, directionKey: d.id === 40 ? 'tech' : 'bond_dividend_lowvol', slot: 'am' },
        position: { x: (mail.position?.x ?? 0) - 80, y: (mail.position?.y ?? 0) + 120 }
      }
      nodes.push(render)
      const { src, dst } = endpointKeys(edges[0])
      // 记下 mail 的原入边（save→mail）后删除
      const inIdx = edges.findIndex((e: any) => e[dst] === mail.id)
      const upstreamId = inIdx >= 0 ? String(edges[inIdx][src]) : undefined
      if (inIdx >= 0) edges.splice(inIdx, 1)
      if (!upstreamId) throw new Error(`#${d.id} mail 节点无入边，链路异常`)
      // 以任一现有边为模板（保留画布属性），规范两条新边：原上游→render→mail
      const tmpl: any = JSON.parse(JSON.stringify(edges[0]))
      const saveToRender: any = { ...tmpl, id: 'e_render_in' }; saveToRender[src] = upstreamId; saveToRender[dst] = 'render'
      const renderToMail: any = { ...tmpl, id: 'e_render_mail' }; renderToMail[src] = 'render'; renderToMail[dst] = mail.id
      edges.push(saveToRender, renderToMail)
    } else {
      // 已有 render：同步方向配置（幂等修正）
      render.config = render.config || {}
      render.config.directionKey = d.id === 40 ? 'tech' : 'bond_dividend_lowvol'
    }

    // 3. mailSend 引用更新（幂等，无条件覆盖）
    mail.config = mail.config || {}
    mail.config.html = '{{render.html}}'
    mail.config.subject = '{{render.subject}}'

    if (dry) { console.log('  [dry] 不写库'); continue }
    await conn.execute('UPDATE workflow_definition SET nodes=?, edges=? WHERE id=?', [
      JSON.stringify(nodes), JSON.stringify(edges), d.id
    ])
    console.log('  已更新（directionKey=' + render.config.directionKey + '，nodes=' + nodes.length + '，edges=' + edges.length + '）')
  }

  await conn.end()
  console.log('完成' + (dry ? '（dry 未写库）' : ''))
}
main().catch(e => { console.error('失败:', e.message); process.exit(1) })
