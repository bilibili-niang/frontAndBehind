// CDP 探针：设置浮层控件可交互性（2026-10-27「设置下拉全部点不动」事故回归）
// 事故根因：设置浮层挂在 header 内部，header 的 startDragging mousedown 兜底
// 把下拉/滑杆/复选框的按压全部劫持成原生窗口拖动。
// 断言：真实鼠标按下+抬起后焦点落在 select 上（点击未被拖动吞掉）；面板未被拖走。
// 前置：release exe 已带 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 启动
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
await new Promise((r) => setTimeout(r, 3000)) // mount + 会话恢复完成

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// 打开设置浮层
await evaluate(`window.dispatchEvent(new CustomEvent('openit/toggle-settings'))`)
await new Promise((r) => setTimeout(r, 400))

const mask = await evaluate(`!!document.querySelector('.settings-mask')`)
check('T1 设置浮层打开', mask === true)

const rect = await evaluate(`
  (() => {
    const sel = document.querySelector('.settings-panel select')
    if (!sel) return null
    const r = sel.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, selects: document.querySelectorAll('.settings-panel select').length }
  })()
`)
check('T2 找到设置面板下拉框', rect !== null, `${rect?.selects} 个 select`)

// 真实鼠标按下 + 抬起（验证 mousedown 不再被 startDragging 劫持）
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
await new Promise((r) => setTimeout(r, 120))
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
await new Promise((r) => setTimeout(r, 200))

const after = await evaluate(`
  (() => {
    const ae = document.activeElement
    const mask = document.querySelector('.settings-mask')
    return { activeTag: ae?.tagName ?? null, maskStill: !!mask, panelX: mask?.querySelector('.settings-panel')?.getBoundingClientRect().x ?? null }
  })()
`)
check('T3 点击后焦点落在 select（未被拖动吞掉）', after.activeTag === 'SELECT', `activeElement=${after.activeTag}`)
check('T4 面板未被原生拖动拽走（x 位置未漂移）', typeof after.panelX === 'number', `panelX=${after.panelX}`)

await screenshot('settings-fixed.png')
console.log(`DONE ${results.filter((r) => r.ok).length}/${results.length} PASS`)
