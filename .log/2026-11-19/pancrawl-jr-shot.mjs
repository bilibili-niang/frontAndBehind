/**
 * 网盘爬取页 json-render 重构验证截图（本地 dev 临时脚本，2026-11-19）
 * 复用 screenshot-watch.mjs 的 chrome headless + CDP 范式：
 * 写 localStorage token → 跳转 pan-crawl → 等渲染 → 截图 → 点任务项验证切换 → 再截图
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const token = readFileSync('Z:/frontAndBehind/.log/2026-11-19/dev-token.txt', 'utf8').trim()
const chrome = 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'
const DEBUG_PORT = 9224

const proc = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=' + DEBUG_PORT,
  '--user-data-dir=C:/Users/admin/.workbuddy/tmp/chrome-profile-pc',
  '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' })

const waitDebug = async () => {
  for (let i = 0; i < 30; i++) {
    try { const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`); if (res.ok) return await res.json() } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('CDP endpoint not ready')
}
await waitDebug()
console.log('[cdp] ready')

const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json()
const target = list.find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise(r => { ws.onopen = r })

let msgId = 0
const pending = new Map()
ws.onmessage = ev => {
  const data = JSON.parse(ev.data)
  if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id) }
}
const send = (method, params = {}) => new Promise(resolve => {
  const id = ++msgId
  pending.set(id, resolve)
  ws.send(JSON.stringify({ id, method, params }))
})

await send('Page.enable'); await send('Runtime.enable')

const goto = async (url) => {
  await send('Page.navigate', { url })
  await new Promise(resolve => {
    const handler = ev => {
      const d = JSON.parse(ev.data)
      if (d.method === 'Page.loadEventFired') { ws.removeEventListener('message', handler); resolve() }
    }
    ws.addEventListener('message', handler)
  })
}

const consoleErrors = []
ws.addEventListener('message', ev => {
  const d = JSON.parse(ev.data)
  if (d.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('EXCEPTION: ' + JSON.stringify(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text).slice(0, 300))
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
    consoleErrors.push('CONSOLE: ' + d.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 300))
  }
})

await goto('http://localhost:3300/pkg-admin/')
await send('Runtime.evaluate', { expression: `localStorage.setItem('Blade-Auth', ${JSON.stringify(token)}); localStorage.setItem('Authorization', 'Bearer ' + ${JSON.stringify(token)}); 'ok'` })
console.log('[auth] token set')

await goto('http://localhost:3300/pkg-admin/admin/share/pan-crawl')

let found = 'none'
for (let i = 0; i < 24; i++) {
  await new Promise(r => setTimeout(r, 500))
  const res = await send('Runtime.evaluate', {
    expression: `document.querySelector('.jr-pc-workspace') ? (document.querySelector('.jr-pc-task') ? 'tasks' : 'page') : 'none'`,
    returnByValue: true,
  })
  found = res.result?.result?.value
  if (found === 'tasks' || found === 'page') { console.log('[render]', found, 'after', (i + 1) * 500, 'ms'); break }
}
if (found === 'none') console.log('[render] page not detected in 12s')

await new Promise(r => setTimeout(r, 2500))
const shot1 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('Z:/frontAndBehind/.log/2026-11-19/screenshots/pancrawl-jr-01.png', Buffer.from(shot1.result.data, 'base64'))
console.log('[shot] pancrawl-jr-01.png')

// 点击第二个任务项 → 验证选中切换（spec on.press → selectTask action）
const click = await send('Runtime.evaluate', {
  expression: `(() => { const items = document.querySelectorAll('.jr-pc-task'); if (items.length < 2) return 'no-item'; items[1].click(); return 'clicked' })()`,
  returnByValue: true,
})
console.log('[click]', click.result?.result?.value)
await new Promise(r => setTimeout(r, 3000))
const shot2 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('Z:/frontAndBehind/.log/2026-11-19/screenshots/pancrawl-jr-02-switched.png', Buffer.from(shot2.result.data, 'base64'))
console.log('[shot] pancrawl-jr-02-switched.png')

// 切换后选中态断言
const active = await send('Runtime.evaluate', {
  expression: `(() => { const a = document.querySelectorAll('.jr-pc-task.is-active'); const t = a[0]?.querySelector('.jr-pc-task__title')?.textContent; return a.length + ':' + (t || '') })()`,
  returnByValue: true,
})
console.log('[active-after-click]', active.result?.result?.value)

console.log('[console-errors]', consoleErrors.length ? consoleErrors.slice(0, 8) : 'none')

ws.close()
proc.kill()
process.exit(0)
