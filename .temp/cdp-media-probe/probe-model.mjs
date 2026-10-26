// CDP 探针：Open It 三维模型查看器真机断言（dev 窗口 --remote-debugging-port=9222）
// 用法：dev 起 `pnpm tauri dev -- -- <glb 样本路径>`（拉取模型冷启动直开）后 node probe-model.mjs
// 断言：glb argv 直开 → model-view + canvas + 统计；stl/fbx 二开转发；损坏 glb 错误态

const target = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((t) => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
let seq = 0
const pending = new Map()

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(String(ev.data))
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
})

function send(method, params = {}) {
  const id = ++seq
  return new Promise((resolve) => {
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (res.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(res.result.exceptionDetails).slice(0, 400))
  return res.result?.result?.value
}

await new Promise((r) => ws.addEventListener('open', r))

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

import { spawn } from 'node:child_process'
const exe = 'P:/frontAndBehind/open-it/src-tauri/target/debug/openit-tauri.exe'
const S = 'C:/Users/andes/AppData/Local/Temp/zcode-media'

// ---- A：glb argv 冷启动直开（拉取模型） ----
// vite 冷启动首开要预打包 three chunk（首启可达数十秒），轮询等待而非固定 sleep
let glbReady = false
for (let i = 0; i < 30; i++) {
  glbReady = await evaluate(
    `[...document.querySelectorAll('.tab')].some(t=>t.textContent.includes('triangle.glb')) && !!document.querySelector('.model-view')`,
  )
  if (glbReady) break
  await new Promise((r) => setTimeout(r, 1000))
}
check('A1 model-view 挂载 + argv 直开 triangle.glb', glbReady)
check('A2 canvas 在位且 WebGL 尺寸非零', await evaluate(
  `(() => { const c = document.querySelector('.model-canvas'); return !!c && c.width > 0 && c.height > 0 })()`,
))
check('A3 无错误横幅（glb parse 成功）', await evaluate(`!document.querySelector('.model-error')`))
check('A4 统计指示（顶点数已出）', await evaluate(
  `document.querySelector('.model-stats')?.textContent.includes('顶点') ?? false`,
))
check('A5 loading 已消失', await evaluate(`!document.querySelector('.model-loading')`))

// ---- B：stl 二开转发 ----
spawn(exe, [`${S}/triangle.stl`], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 3000))
// ViewerHost 只渲染活动标签 viewer → 点击 stl 标签后断言其 stats
await evaluate(`
  (async () => {
    const tab = [...document.querySelectorAll('.tab')].find(t => t.textContent.includes('triangle.stl'))
    tab?.click()
    await new Promise(r => setTimeout(r, 1500))
    const stats = document.querySelector('.model-stats')?.textContent ?? ''
    return JSON.stringify({ stlTab: !!tab, stats })
  })()
`).then((v) => {
  const s = JSON.parse(v)
  check('B1 stl 标签打开且 parse 统计出顶点', s.stlTab && s.stats.includes('顶点'), `stats="${s.stats}"`)
})

// ---- C：损坏 glb → 错误横幅 + 系统程序按钮 ----
spawn(exe, [`${S}/fake-corrupt.glb`], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 3000))
check('C1 损坏 glb 出错误横幅', await evaluate(
  `document.querySelector('.model-error')?.textContent.includes('解析失败') ?? false`,
))
check('C2 系统程序打开按钮在位', await evaluate(`!!document.querySelector('.model-open-system')`))

// ---- D：假 fbx → hex 兜底（registry 静态层） ----
spawn(exe, [`${S}/fake.fbx`], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 3000))
check('D1 fbx 路由 hex 视图（不乱码渲染）', await evaluate(
  `[...document.querySelectorAll('.tab')].some(t=>t.textContent.includes('fake.fbx')) && !!document.querySelector('.hex-view, [class*=hex]')`,
))

// 切回 glb 标签确认状态
await evaluate(`
  (async () => {
    const tab = [...document.querySelectorAll('.tab')].find(t => t.textContent.includes('triangle.glb'))
    tab?.click()
    await new Promise(r => setTimeout(r, 500))
    return !!document.querySelector('.model-canvas') && !document.querySelector('.model-error')
  })()
`).then((v) => check('E1 切回 glb 标签渲染恢复', v === true))

const pass = results.filter((r) => r.ok).length
console.log(`\n${pass}/${results.length} green`)
ws.close()
process.exit(pass === results.length ? 0 : 1)
