import fs from 'node:fs'
const portFile = 'C:/Users/andes/AppData/Local/Google/Chrome/User Data/DevToolsActivePort'
const [, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)
const ws = new WebSocket(`ws://127.0.0.1:9222${wsPath}`)
let id = 0
let sessionId = null
const pending = new Map()
const send = (method, params = {}, sid) => new Promise((resolve) => {
  const msgId = ++id
  pending.set(msgId, resolve)
  ws.send(JSON.stringify({ id: msgId, method, params, ...(sid ? { sessionId: sid } : {}) }))
})
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return }
  const sid = m.sessionId
  const fromTarget = sid ? targets[sid] : null
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails
    console.log('EXCEPTION:', d.text, d.exception?.description?.slice(0, 700) || '', fromTarget || '')
  }
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
    console.log('LOG:', m.params.entry.text.slice(0, 400), m.params.entry.url || '', fromTarget || '')
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    console.log('CONSOLE:', m.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 400), fromTarget || '')
  }
}
const targets = {}
ws.onopen = async () => {
  const { targetInfos } = await send('Target.getTargets')
  const t = targetInfos.find(x => x.type === 'page' && x.url.includes('127.0.0.1:3300'))
  if (!t) { console.log('target not found'); process.exit(1) }
  const r = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true })
  sessionId = r.sessionId
  targets[sessionId] = t.url
  await send('Runtime.enable', {}, sessionId)
  await send('Log.enable', {}, sessionId)
  await send('Page.enable', {}, sessionId)
  await send('Page.reload', { ignoreCache: true }, sessionId)
  setTimeout(() => { ws.close(); process.exit(0) }, 12000)
}
