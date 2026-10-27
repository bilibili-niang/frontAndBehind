// CDP 探针：首页 MRU 列表 hover 交互视觉取证（2026-10-27 hover 重设计自检）
// 前置：release exe 已带 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 启动
// 用法：node probe-hover.mjs
// 断言：静止态 meta 可见/actions 隐藏；hover 态面色抬升、meta↔actions 换位、无 accent 描边；
// 取证：Page.captureScreenshot 存 resting.png / hover.png
import { writeFileSync } from 'node:fs'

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

async function screenshot(file) {
  const res = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(file, import.meta.url), Buffer.from(res.result.data, 'base64'))
}

await new Promise((r) => ws.addEventListener('open', r))
await send('Page.enable')
await new Promise((r) => setTimeout(r, 2500)) // 等前端 mount + MRU 渲染

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

let probe = await evaluate(`
  (() => {
    const item = document.querySelector('.mru-item')
    if (!item) return null
    const r = item.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, count: document.querySelectorAll('.mru-item').length }
  })()
`)
if (!probe) {
  // 会话恢复了激活标签 → 点品牌回首页（goHome 保留标签仅切视图）
  await evaluate(`document.querySelector('.brand')?.click()`)
  await new Promise((r) => setTimeout(r, 800))
  probe = await evaluate(`
    (() => {
      const item = document.querySelector('.mru-item')
      if (!item) return null
      const r = item.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, count: document.querySelectorAll('.mru-item').length }
    })()
  `)
}
if (!probe) throw new Error('首页 MRU 列表未渲染（无历史记录？）')
check('H0 MRU 列表渲染', true, `${probe.count} 条历史`)

// ---- 静止态 ----
const rest = await evaluate(`
  (() => {
    const item = document.querySelector('.mru-item')
    const meta = getComputedStyle(item.querySelector('.item-meta'))
    const act = getComputedStyle(item.querySelector('.item-actions'))
    const cs = getComputedStyle(item)
    return { metaOp: meta.opacity, actOp: act.opacity, actPe: act.pointerEvents, bg: cs.backgroundColor, border: cs.borderColor, transform: cs.transform }
  })()
`)
check('H1 静止态 meta 可见', rest.metaOp === '1', `opacity=${rest.metaOp}`)
check('H2 静止态 actions 隐藏且不可点', rest.actOp === '0' && rest.actPe === 'none', `opacity=${rest.actOp} pe=${rest.actPe}`)

await screenshot('hover-resting.png')

// ---- 真实鼠标移入（驱动 :hover）----
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: probe.x, y: probe.y, button: 'none' })
await new Promise((r) => setTimeout(r, 300)) // 等过渡完成

const hov = await evaluate(`
  (() => {
    const item = document.querySelector('.mru-item:hover')
    if (!item) return null
    const meta = getComputedStyle(item.querySelector('.item-meta'))
    const act = getComputedStyle(item.querySelector('.item-actions'))
    const cs = getComputedStyle(item)
    return { metaOp: meta.opacity, actOp: act.opacity, actPe: act.pointerEvents, bg: cs.backgroundColor, border: cs.borderColor, transform: cs.transform }
  })()
`)
check('H3 :hover 生效', hov !== null)
if (hov) {
  check('H4 hover 态 actions 换位显示且可点', hov.actOp === '1' && hov.actPe === 'auto', `opacity=${hov.actOp} pe=${hov.actPe}`)
  check('H5 hover 态 meta 隐藏', hov.metaOp === '0', `opacity=${hov.metaOp}`)
  check('H6 无 accent 描边（不变框）', hov.border === rest.border, `border=${hov.border}`)
  check('H7 不上浮（transform 保持 none）', hov.transform === rest.transform && (hov.transform === 'none' || hov.transform === 'matrix(1, 0, 0, 1, 0, 0)'), `transform=${hov.transform}`)
  check('H8 面色抬升（背景变化）', hov.bg !== rest.bg, `${rest.bg} → ${hov.bg}`)
}

await screenshot('hover-hovered.png')
console.log(`DONE ${results.filter((r) => r.ok).length}/${results.length} PASS`)
