// 自证：页面由 json-render spec 驱动渲染（输出 Renderer 实际消费的 spec 摘要）
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
const token = readFileSync('Z:/frontAndBehind/.log/2026-11-19/dev-token.txt', 'utf8').trim()
const chrome = 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'
const proc = spawn(chrome, ['--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=9225','--user-data-dir=C:/Users/admin/.workbuddy/tmp/chrome-profile-jr','--window-size=1440,900','about:blank'], { stdio: 'ignore' })
const wait = async () => { for (let i=0;i<30;i++){ try { const r = await fetch('http://127.0.0.1:9225/json/version'); if (r.ok) return } catch{} await new Promise(r=>setTimeout(r,500)) } }
await wait()
const list = await (await fetch('http://127.0.0.1:9225/json/list')).json()
const ws = new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl)
await new Promise(r=>{ws.onopen=r})
let id=0; const p=new Map()
ws.onmessage=e=>{const d=JSON.parse(e.data); if(d.id&&p.has(d.id)){p.get(d.id)(d);p.delete(d.id)}}
const send=(m,pa={})=>new Promise(res=>{const i=++id;p.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:pa}))})
await send('Page.enable'); await send('Runtime.enable')
const goto=async u=>{await send('Page.navigate',{url:u});await new Promise(res=>{const h=e=>{const d=JSON.parse(e.data);if(d.method==='Page.loadEventFired'){ws.removeEventListener('message',h);res()}};ws.addEventListener('message',h)})}
await goto('http://localhost:3301/pkg-admin/')
await send('Runtime.evaluate',{expression:`localStorage.setItem('Blade-Auth', ${JSON.stringify(token)}); 'ok'`})
await goto('http://localhost:3301/pkg-admin/market/watch')
await new Promise(r=>setTimeout(r,3500))
// 验证 1：DOM 结构是 json-render registry 产物（jr-* 类由 catalog.tsx 的 h() 实现产出）
const dom = await send('Runtime.evaluate',{expression:`
JSON.stringify({
  gridByJr: !!document.querySelector('.jr-watch-grid'),
  cards: document.querySelectorAll('.jr-watch-card').length,
  statText: document.querySelector('.jr-watch-grid__stats')?.textContent?.trim()?.slice(0,30),
})
`,returnByValue:true})
console.log('[DOM]', dom.result.result.value)
// 验证 2：搜索框宽度（新样式生效）
const search = await send('Runtime.evaluate',{expression:`
(() => { const el = document.querySelector('.ice-market-watch__search'); const r = el.getBoundingClientRect(); return JSON.stringify({width: Math.round(r.width), maxWidth: getComputedStyle(el).maxWidth}) })()
`,returnByValue:true})
console.log('[SEARCH]', search.result.result.value)
// 截图
const shot = await send('Page.captureScreenshot',{format:'png'})
writeFileSync('Z:/frontAndBehind/.log/2026-11-19/screenshots/watch-new-03-searchbar.png', Buffer.from(shot.result.data,'base64'))
console.log('[shot] saved')
ws.close(); proc.kill(); process.exit(0)
