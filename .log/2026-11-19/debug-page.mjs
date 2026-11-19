import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
const token = readFileSync('Z:/frontAndBehind/.log/2026-11-19/dev-token.txt', 'utf8').trim()
const chrome = 'C:/Users/admin/AppData/Local/ms-playwright/chromium-1200/chrome-win64/chrome.exe'
const proc = spawn(chrome, ['--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=9226','--user-data-dir=C:/Users/admin/.workbuddy/tmp/chrome-profile-jr','--window-size=1440,900','about:blank'], { stdio: 'ignore' })
const wait = async () => { for (let i=0;i<30;i++){ try { const r = await fetch('http://127.0.0.1:9226/json/version'); if (r.ok) return } catch{} await new Promise(r=>setTimeout(r,500)) } }
await wait()
const list = await (await fetch('http://127.0.0.1:9226/json/list')).json()
const ws = new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl)
await new Promise(r=>{ws.onopen=r})
let id=0; const p=new Map()
ws.onmessage=e=>{const d=JSON.parse(e.data); if(d.id&&p.has(d.id)){p.get(d.id)(d);p.delete(d.id)}}
const send=(m,pa={})=>new Promise(res=>{const i=++id;p.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:pa}))})
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
const errors = []
ws.addEventListener('message', e => {
  const d = JSON.parse(e.data)
  if (d.method === 'Runtime.exceptionThrown') errors.push('EXC: ' + (d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text || '').slice(0, 250))
  if (d.method === 'Network.responseReceived') {
    const s = d.params.response.status
    const u = d.params.response.url
    if (s >= 400 && !u.includes('.ts') && !u.includes('.vue') && !u.includes('.scss')) errors.push(`HTTP ${s}: ${u.slice(0, 120)}`)
  }
})
const goto=async u=>{await send('Page.navigate',{url:u});await new Promise(res=>{const h=e=>{const d=JSON.parse(e.data);if(d.method==='Page.loadEventFired'){ws.removeEventListener('message',h);res()}};ws.addEventListener('message',h)})}
await goto('http://localhost:3301/pkg-admin/')
await send('Runtime.evaluate',{expression:`localStorage.setItem('Blade-Auth', ${JSON.stringify(token)}); 'ok'`})
await goto('http://localhost:3301/pkg-admin/market/watch')
await new Promise(r=>setTimeout(r,6000))
const state = await send('Runtime.evaluate',{expression:`
JSON.stringify({
  url: location.href.slice(0, 80),
  hasWatch: !!document.querySelector('.ice-market-watch'),
  hasGrid: !!document.querySelector('.jr-watch-grid'),
  bodyChildren: document.querySelector('#app')?.children.length,
  bodyTextSample: document.body.innerText.slice(0, 150).replace(/\\n/g, ' | '),
})
`,returnByValue:true})
console.log('[STATE]', state.result.result.value)
console.log('[ERRORS]', errors.length ? errors.slice(0, 6) : 'none')
ws.close(); proc.kill(); process.exit(0)
