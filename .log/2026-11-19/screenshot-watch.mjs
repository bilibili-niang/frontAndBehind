/**
 * 市场自选页 json-render 重构验证截图（本地 dev 临时脚本，2026-11-19）
 *
 * chrome headless + CDP（原生 WebSocket）：写 localStorage token → 跳转页面 → 截图 → 点卡片验证持仓展开 → 再截图
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const token = readFileSync('Z:/frontAndBehind/.log/2026-11-19/dev-token.txt', 'utf8').trim()
const chrome = 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'
const DEBUG_PORT = 9223

const proc = spawn(chrome, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--remote-debugging-port=' + DEBUG_PORT,
  '--user-data-dir=C:/Users/admin/.workbuddy/tmp/chrome-profile-jr',
  '--window-size=1440,900',
  'about:blank',
], { stdio: 'ignore' })

const waitDebug = async () => {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)
      if (res.ok) return await res.json()
    } catch { /* retry */ }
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
const events = []
ws.onmessage = ev => {
  const data = JSON.parse(ev.data)
  if (data.id && pending.has(data.id)) {
    pending.get(data.id)(data)
    pending.delete(data.id)
  } else if (data.method) {
    events.push(data)
  }
}
const send = (method, params = {}) => new Promise(resolve => {
  const id = ++msgId
  pending.set(id, resolve)
  ws.send(JSON.stringify({ id, method, params }))
})

await send('Page.enable')
await send('Runtime.enable')
await send('Log.enable')
await send('Network.enable')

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

// 收集 console error 与未捕获异常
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

await goto('http://localhost:3301/pkg-admin/')
await send('Runtime.evaluate', { expression: `localStorage.setItem('Blade-Auth', ${JSON.stringify(token)}); localStorage.setItem('Authorization', 'Bearer ' + ${JSON.stringify(token)}); 'ok'` })
console.log('[auth] token set')

await goto('http://localhost:3301/pkg-admin/market/watch')

let found = 'none'
for (let i = 0; i < 24; i++) {
  await new Promise(r => setTimeout(r, 500))
  const res = await send('Runtime.evaluate', {
    expression: `document.querySelector('.ice-market-watch') ? (document.querySelector('.jr-watch-grid') ? 'grid' : 'page') : 'none'`,
    returnByValue: true,
  })
  found = res.result?.result?.value
  if (found === 'grid' || found === 'page') { console.log('[render]', found, 'after', (i + 1) * 500, 'ms'); break }
}
if (found === 'none') console.log('[render] page not detected in 12s')

await new Promise(r => setTimeout(r, 2500))
const shot1 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('Z:/frontAndBehind/.log/2026-11-19/screenshots/watch-new-01.png', Buffer.from(shot1.result.data, 'base64'))
console.log('[shot] watch-new-01.png')

// 点击第一张卡片头部 → 持仓穿透展开
const click = await send('Runtime.evaluate', {
  expression: `(() => { const h = document.querySelector('.jr-watch-card__head'); if (!h) return 'no-head'; h.click(); return 'clicked' })()`,
  returnByValue: true,
})
console.log('[click]', click.result?.result?.value)
await new Promise(r => setTimeout(r, 2500))
const shot2 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('Z:/frontAndBehind/.log/2026-11-19/screenshots/watch-new-02-holdings.png', Buffer.from(shot2.result.data, 'base64'))
console.log('[shot] watch-new-02-holdings.png')

console.log('[console-errors]', consoleErrors.length ? consoleErrors.slice(0, 8) : 'none')

ws.close()
proc.kill()
process.exit(0)
