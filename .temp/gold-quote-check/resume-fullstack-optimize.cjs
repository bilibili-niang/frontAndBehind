/**
 * 全栈版简历细节优化（2026-11-19 用户逐条确认）
 * 走生产 API 读-改-写 + 回读校验；每处替换带断言，找不到旧值即报错，不静默跳过。
 *
 * A1 卡猫开始时间 2024.03 -> 2024.04
 * A2 技能移除 Tailwind CSS
 * A3 uniapp -> uni-app（保留，用户确认两技术都用过）
 * A4 简历名保留"三年"（面向 27 年面试）
 * B1 profile.title agent全栈开发 -> AI 全栈开发工程师（简历名同步）
 * B2 summary 全栈/AI 能力前置
 * B3 技能重排 + 新增独立 LLM 应用开发条目
 * B4 三个工作项目 role 补后端参与 + 涉及技术补对应后端栈
 * C1 全角 ．(U+FF0E) -> . （上次半角化 MAP 漏项，三份全补）
 * C2 术语大小写统一
 * C3 渲染模式统一为 normal（卡猫、教育原为 markdown）
 * C4 运动馆小程序深链去掉换行
 */

const BASE = 'https://api.fight4beauty.com'
const ID = '4c90834375994fc9aae9fe24b70c2298'
// 三份简历统一补 C1（半角化是 11-19 既定要求，此处只做幂等的全角->半角，无其他改动）
const ALL_IDS = [
  ['4c90834375994fc9aae9fe24b70c2298', '全栈版'],
  ['944ead67afdb4753856d862d193ad84d', '前端公开版'],
  ['a61a656fc01e4c1eadc91cd337755306', 'XXX副本']
]

const to = (s) => BASE + s
const jget = async (url, headers) => {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) })
  return await r.json()
}

/** 断言式替换：old 必须出现 expected 次，否则抛错 */
function rep(str, oldS, newS, expected, label) {
  const n = str.split(oldS).length - 1
  if (n !== expected) {
    throw new Error(`[${label}] 替换断言失败: "${oldS.slice(0, 50)}..." 期望 ${expected} 次, 实际 ${n} 次`)
  }
  return str.split(oldS).join(newS)
}

/** 全角->半角（补 U+FF0E 等上次漏项），幂等 */
function toHalf(s) {
  if (typeof s !== 'string') return s
  const MAP = [
    ['……', '...'], ['——', '--'], ['“', '"'], ['”', '"'], ['‘', "'"], ['’', "'"],
    ['、', ','], ['，', ','], ['。', '.'], ['．', '.'], ['；', ';'], ['：', ':'], ['？', '?'], ['！', '!'],
    ['（', '('], ['）', ')'], ['【', '['], ['】', ']'], ['《', '<'], ['》', '>'],
    ['｛', '{'], ['｝', '}'], ['～', '~'], ['％', '%'], ['＋', '+'], ['－', '-'],
    ['＝', '='], ['＊', '*'], ['／', '/'], ['＼', '\\'], ['｜', '|'], ['…', '.'], ['　', ' '],
    ['「', '"'], ['」', '"'], ['『', '"'], ['』', '"']
  ]
  let out = s
  for (const [a, b] of MAP) out = out.split(a).join(b)
  out = out.replace(/[Ａ-Ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  out = out.replace(/[ａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  out = out.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  return out
}
const walkHalf = (o) => {
  if (typeof o === 'string') return toHalf(o)
  if (Array.isArray(o)) return o.map(walkHalf)
  if (o && typeof o === 'object') { const r = {}; for (const k of Object.keys(o)) r[k] = walkHalf(o[k]); return r }
  return o
}
const FULL = /[，。；：？！（）【】《》“”‘’「」『』、．～％＋－＝＊／＼｜…—　Ａ-Ｚａ-ｚ０-９]/
const scan = (o, path, hits) => {
  if (typeof o === 'string') { if (FULL.test(o)) hits.push(path + ': ' + o.slice(0, 70)) }
  else if (Array.isArray(o)) o.forEach((v, i) => scan(v, path + '[' + i + ']', hits))
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) scan(o[k], path + '.' + k, hits)
}

async function main() {
  // 登录（POST）
  const lr = await fetch(to('/api/user/login'), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }),
    signal: AbortSignal.timeout(20000)
  })
  const lj = await lr.json()
  const tk = lj && lj.data && lj.data.token
  if (!tk) throw new Error('login fail: ' + JSON.stringify(lj).slice(0, 150))
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }
  console.log('login ok')

  // ---------- C1：三份简历全角补齐 ----------
  for (const [rid, label] of ALL_IDS) {
    const j = await jget(to('/api/resume/detail/' + rid), H)
    let d = j.data.data
    if (typeof d === 'string') d = JSON.parse(d)
    const before = []
    scan(d.content, 'content', before)
    const nd = walkHalf(d)
    const after = []
    scan(nd.content, 'content', after)
    if (after.length) throw new Error(`[${label}] 半角化后仍有全角: ` + after.join(' | '))
    if (before.length) {
      const r = await fetch(to('/api/resume/update/' + rid), {
        method: 'PUT', headers: H, body: JSON.stringify({ data: nd }), signal: AbortSignal.timeout(20000)
      })
      const rj = await r.json().catch(() => null)
      console.log(`[${label}] C1 半角补齐: 修 ${before.length} 处 -> update ${r.status}`)
      before.forEach((h) => console.log('    ' + h))
    } else {
      console.log(`[${label}] C1 半角补齐: 无残留,跳过写入`)
    }
  }

  // ---------- 主简历内容优化 ----------
  const j = await jget(to('/api/resume/detail/' + ID), H)
  let d = j.data.data
  if (typeof d === 'string') d = JSON.parse(d)
  const c = d.content
  const L = '全栈版'

  // A1 卡猫开始时间
  const expKama = c.experiences.find((e) => e.id === 'exp-1')
  if (!expKama) throw new Error('未找到卡猫经历 exp-1')
  if (expKama.startDate !== '2024.03') throw new Error('A1 卡猫 startDate 非 2024.03: ' + expKama.startDate)
  expKama.startDate = '2024.04'

  // B1 职位头衔
  if (c.profile.title !== 'agent全栈开发') throw new Error('B1 title 非预期: ' + c.profile.title)
  c.profile.title = 'AI 全栈开发工程师'

  // B2 summary 全栈/AI 前置
  if (!c.profile.summary.startsWith('3 年开发经验:前端主力')) throw new Error('B2 summary 起始非预期')
  c.profile.summary = [
    'AI 全栈开发:3 年开发经验,后端覆盖 Java,Python,Node.js(Koa + Sequelize + MySQL)与 MQTT 硬件交互,前端主力 Vue3 + TypeScript,能独立完成 AI 应用从服务端到多端界面的全栈交付',
    '深度 AI 协作与 LLM 应用:以 Claude Code 等 AI 编码代理 + AGENTS.md 工程化规范驱动日常开发,自研 LLM 低代码工作流编排引擎(55+ 节点),熟悉 agent 化开发范式',
    '数据可视化与低代码方向:ECharts / VChart 图表开发,参与大屏低代码平台,视频监控管理平台核心研发'
  ].join('\n')

  // C3 渲染模式统一 normal（卡猫、教育）
  if (expKama.renderMode !== 'markdown') throw new Error('C3 卡猫 renderMode 非 markdown')
  expKama.renderMode = 'normal'
  delete expKama.markdownStyle
  const edu = c.educations[0]
  if (edu.renderMode !== 'markdown') throw new Error('C3 教育 renderMode 非 markdown')
  edu.renderMode = 'normal'
  delete edu.markdownStyle

  // C2 卡猫技术栈大小写
  expKama.description = rep(
    expKama.description,
    '技术栈:vue, ts, vite, taro, java, mqtt',
    '技术栈:Vue,TS,Vite,Taro,Java,MQTT',
    1, L
  )

  // C2 安腾 pc -> PC
  const expAnt = c.experiences.find((e) => e.id === 'exp-2')
  if (!expAnt) throw new Error('未找到安腾经历 exp-2')
  expAnt.description = rep(expAnt.description, '负责pc管理后台', '负责PC管理后台', 1, L)

  // C2 教育 Nodejs / ai
  edu.description = rep(edu.description, 'Nodejs', 'Node.js', 1, L)
  edu.description = rep(edu.description, '使用ai协作开发', '使用AI协作开发', 1, L)

  // ---------- B4 + C1/C2：projects ----------
  const pAll = c.projects.find((p) => p.id === 'proj-5')
  const pZan = c.projects.find((p) => p.id === 'proj-7')
  const pGo = c.projects.find((p) => p.id === 'proj-6')
  const pSport = c.projects.find((p) => p.id === 'proj-3')
  if (!pAll || !pZan || !pGo || !pSport) throw new Error('projects id 不全')

  // B4 role 补后端参与
  if (pAll.role !== '前端开发') throw new Error('B4 AllInOne role 非预期: ' + pAll.role)
  pAll.role = '前端 / Python 后端'
  if (pGo.role !== '前端开发') throw new Error('B4 go-view role 非预期: ' + pGo.role)
  pGo.role = '前端 / Node 后端'
  if (pSport.role !== '前端开发(研发组)') throw new Error('B4 运动馆 role 非预期: ' + pSport.role)
  pSport.role = '前端 / Java 后端(研发组)'

  // B4 + C2 AllInOne 涉及技术（补 Python、统一大小写）
  pAll.description = rep(
    pAll.description,
    '- 涉及技术:vue2, element-ui, vuex, pnpm workspace, scss, webpack',
    '- 涉及技术:Vue2,Element UI,Vuex,pnpm workspace,SCSS,Webpack,Python',
    1, L
  )
  // C1 全角 ．已由前段三份统一半角化步骤修复，此处不再重复断言

  // C2 攒点工具 技术行大小写
  pZan.description = rep(
    pZan.description,
    '- 技术: vue3, typescript, vite, pnpm workspace, koa, sequelize, mysql, websocket',
    '- 技术:Vue3,TypeScript,Vite,pnpm workspace,Koa,Sequelize,MySQL,WebSocket',
    1, L
  )

  // B4 + C2 go-view 涉及技术（补 Node.js）
  pGo.description = rep(
    pGo.description,
    '- 涉及技术:vue3, vite, typescript, pinia, naive ui, echarts, vchart',
    '- 涉及技术:Vue3,Vite,TypeScript,Pinia,Naive UI,ECharts,VChart,Node.js',
    1, L
  )

  // C4 小程序深链去换行
  pSport.description = rep(pSport.description, '线上体验地址:\n#小程序', '线上体验地址:#小程序', 1, L)
  // B4 + C2 运动馆涉及技术（补 Java）
  pSport.description = rep(
    pSport.description,
    '- 涉及技术:antV,taro,tsx,vue',
    '- 涉及技术:AntV,Taro,Vue,TSX,Java',
    1, L
  )

  // ---------- B3：技能重排 + 新增 LLM 条目 + A2/A3 ----------
  const byId = (id) => {
    const s = c.skills.find((x) => x.id === id)
    if (!s) throw new Error('未找到技能 ' + id)
    return s
  }
  const s1 = byId('skill-1'), s2 = byId('skill-2'), s3 = byId('skill-3')
  const s4 = byId('skill-4'), s5 = byId('skill-5'), s6 = byId('skill-6')
  const s7 = byId('skill-7'), s8 = byId('skill-8')

  // A2 移除 Tailwind
  if (!s6.name.includes('Tailwind CSS')) throw new Error('A2 skill-6 未含 Tailwind')
  s6.name = s6.name.replace(/,?\s*Tailwind CSS/, '')
  if (s6.name !== 'UI 与样式:Element UI,Naive UI,Ant Design,SCSS') throw new Error('A2 skill-6 结果非预期: ' + s6.name)

  // A3 uniapp -> uni-app
  if (!s7.name.includes('uniapp')) throw new Error('A3 skill-7 未含 uniapp')
  s7.name = s7.name.replace('uniapp', 'uni-app')

  // skill-8 去掉 LLM 尾巴（由新 skill-9 承接）
  if (!s8.name.endsWith('LLM 工作流引擎服务端')) throw new Error('skill-8 尾部非预期: ' + s8.name)
  s8.name = '后端开发:Java,Python,Node.js(Koa + Sequelize + MySQL),RESTful API 与双 Token 鉴权体系,MQTT 硬件对接'

  // 新增 LLM 应用开发
  const s9 = {
    id: 'skill-9',
    name: 'LLM 应用开发:LLM API 集成与 Prompt 工程,自研低代码工作流编排引擎(画布编辑器 + 拓扑执行,55+ 节点),落地资源审查/市场研判/简历润色/题库生成',
    renderMode: 'normal'
  }
  // 顺序：核心框架 -> 后端 -> LLM 应用 -> AI 协作 -> 可视化 -> 工程化 -> DevOps -> UI -> 跨端
  c.skills = [s1, s8, s9, s2, s3, s4, s5, s6, s7]

  // 全角终检（写前）
  const pre = []
  scan(c, 'content', pre)
  if (pre.length) throw new Error('写前仍有全角: ' + pre.join(' | '))

  // 写入
  const r = await fetch(to('/api/resume/update/' + ID), {
    method: 'PUT', headers: H, body: JSON.stringify({ data: d }), signal: AbortSignal.timeout(20000)
  })
  const rj = await r.json().catch(() => null)
  console.log('\n[全栈版] update:', r.status, JSON.stringify(rj).slice(0, 120))
  if (!rj || rj.success !== true) throw new Error('update 未成功')

  // 简历名同步（PATCH rename）
  const rr = await fetch(to('/api/resume/rename/' + ID), {
    method: 'PATCH', headers: H, body: JSON.stringify({ title: 'AI全栈开发工程师_三年_张嘉凯' }),
    signal: AbortSignal.timeout(20000)
  })
  const rrj = await rr.json().catch(() => null)
  console.log('[全栈版] rename:', rr.status, JSON.stringify(rrj).slice(0, 120))

  // ---------- 回读校验 ----------
  const b = await jget(to('/api/resume/detail/' + ID), H)
  let bd = b.data.data
  if (typeof bd === 'string') bd = JSON.parse(bd)
  const bc = bd.content
  const chk = []
  const ck = (cond, msg) => { if (!cond) chk.push(msg) }

  ck(bc.profile.title === 'AI 全栈开发工程师', 'title=' + bc.profile.title)
  ck(bc.profile.summary.startsWith('AI 全栈开发:'), 'summary 未前置')
  ck(bc.experiences.find((e) => e.id === 'exp-1').startDate === '2024.04', '卡猫 startDate=' + bc.experiences.find((e) => e.id === 'exp-1').startDate)
  ck(bc.experiences.find((e) => e.id === 'exp-1').renderMode === 'normal', '卡猫 renderMode 未统一')
  ck(bc.experiences.find((e) => e.id === 'exp-1').description.includes('Vue,TS,Vite,Taro,Java,MQTT'), '卡猫技术栈未统一')
  ck(bc.experiences.find((e) => e.id === 'exp-2').description.includes('PC管理后台'), '安腾 PC 未改')
  ck(bc.educations[0].description.includes('Node.js') && bc.educations[0].description.includes('使用AI协作开发'), '教育术语未改')
  ck(bc.educations[0].renderMode === 'normal', '教育 renderMode 未统一')
  ck(bc.projects.find((p) => p.id === 'proj-5').role === '前端 / Python 后端', 'AllInOne role')
  ck(bc.projects.find((p) => p.id === 'proj-6').role === '前端 / Node 后端', 'go-view role')
  ck(bc.projects.find((p) => p.id === 'proj-3').role === '前端 / Java 后端(研发组)', '运动馆 role')
  ck(!bc.projects.some((p) => p.description.includes('．')), '仍有全角 ．')
  ck(bc.projects.find((p) => p.id === 'proj-3').description.includes('线上体验地址:#小程序'), 'C4 深链仍有换行')
  ck(bc.projects.find((p) => p.id === 'proj-5').description.includes('Webpack,Python'), 'AllInOne 未补 Python')
  ck(bc.projects.find((p) => p.id === 'proj-6').description.includes('VChart,Node.js'), 'go-view 未补 Node.js')
  ck(bc.projects.find((p) => p.id === 'proj-3').description.includes('TSX,Java'), '运动馆未补 Java')
  ck(bc.skills.length === 9, 'skills 数量=' + bc.skills.length)
  ck(bc.skills.map((s) => s.id).join(',') === 'skill-1,skill-8,skill-9,skill-2,skill-3,skill-4,skill-5,skill-6,skill-7', '技能顺序=' + bc.skills.map((s) => s.id).join(','))
  ck(!JSON.stringify(bc.skills).includes('Tailwind'), 'Tailwind 未移除')
  ck(bc.skills.find((s) => s.id === 'skill-7').name.includes('uni-app'), 'uni-app 未改')
  ck(bc.skills.find((s) => s.id === 'skill-9').name.startsWith('LLM 应用开发'), 'skill-9 缺失')
  ck(b.data.title === 'AI全栈开发工程师_三年_张嘉凯', '简历名=' + b.data.title)
  const post = []
  scan(bc, 'content', post)
  ck(post.length === 0, '回读全角: ' + post.join(' | '))

  console.log('\n=== 回读校验 ===')
  if (chk.length) { chk.forEach((m) => console.log('  FAIL ' + m)); throw new Error('校验失败 ' + chk.length + ' 项') }
  console.log('  全部通过 (' + (23) + ' 项断言)')
  console.log('\n职位:', bc.profile.title)
  console.log('简历名:', b.data.title)
  console.log('summary:\n' + bc.profile.summary.split('\n').map((l) => '  | ' + l).join('\n'))
  console.log('技能顺序:')
  bc.skills.forEach((s, i) => console.log(`  ${i + 1}. ${s.name.slice(0, 52)}${s.name.length > 52 ? '…' : ''}`))
  console.log('项目 role:')
  bc.projects.forEach((p) => console.log(`  ${p.name.slice(0, 20)} -> ${p.role}`))
  console.log('卡猫:', bc.experiences.find((e) => e.id === 'exp-1').startDate, '-', bc.experiences.find((e) => e.id === 'exp-1').endDate)
}

main().catch((e) => { console.error('\nERR', e.message); process.exit(1) })
