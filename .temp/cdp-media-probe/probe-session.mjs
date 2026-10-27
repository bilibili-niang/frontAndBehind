// CDP 探针：会话恢复端到端（2026-10-27「启动回显关闭时打开的文件」）
// phase=save  断言 argv 冷启动开了 3 个标签且激活最后者（随后外部硬退，debounce 已落库）
// phase=check 断言无 argv 重启后：3 标签回显、激活态还原、丢失文件标签 errored + 友好错误文案
// 用法：node probe-session.mjs save|check
import { writeFileSync } from 'node:fs'

const phase = process.argv[2] ?? 'save'
const TMP = 'C:/Users/admin/AppData/Local/Temp/zcode-session/'
const GOOD1 = TMP + 'sess-good1.txt'
const DOOMED = TMP + 'sess-doomed.txt'
const GOOD2 = TMP + 'sess-good2.txt'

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
await new Promise((r) => setTimeout(r, 3500)) // mount + 会话恢复/argv 拉取完成

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

const state = await evaluate(`
  (() => {
    const tabs = [...document.querySelectorAll('.tab')]
    const active = tabs.find((t) => t.classList.contains('active'))
    return {
      count: tabs.length,
      names: tabs.map((t) => t.querySelector('.tab-name')?.textContent),
      activeName: active?.querySelector('.tab-name')?.textContent ?? null,
      erroredNames: tabs.filter((t) => t.classList.contains('errored')).map((t) => t.querySelector('.tab-name')?.textContent),
      bodyHasError: document.body.textContent.includes('文件不存在或已被移动'),
    }
  })()
`)

if (phase === 'save') {
  check('S1 argv 冷启动开 3 标签', state.count === 3, JSON.stringify(state.names))
  check('S2 激活最后打开者（保存激活态的种子）', state.activeName === 'sess-good2.txt', `active=${state.activeName}`)
} else {
  check('R1 重启后 3 标签回显', state.count === 3, JSON.stringify(state.names))
  check('R2 标签顺序保持保存时顺序', JSON.stringify(state.names) === JSON.stringify(['sess-good1.txt', 'sess-doomed.txt', 'sess-good2.txt']), JSON.stringify(state.names))
  check('R3 激活态还原（good2）', state.activeName === 'sess-good2.txt', `active=${state.activeName}`)
  check('R4 丢失文件标签进 errored 态', state.erroredNames.includes('sess-doomed.txt'), JSON.stringify(state.erroredNames))
  // 点开丢失标签 → 内容区友好文案
  await evaluate(`
    (() => {
      const t = [...document.querySelectorAll('.tab')].find((t) => t.classList.contains('errored'))
      t?.click()
    })()
  `)
  await new Promise((r) => setTimeout(r, 400))
  const err = await evaluate(`
    (() => {
      const pending = document.querySelector('.pending')
      return { shown: !!pending, text: document.querySelector('.pending-sub')?.textContent ?? '' }
    })()
  `)
  check('R5 丢失标签内容区友好错误文案', err.shown && err.text.includes('文件不存在或已被移动'), err.text)
  await screenshot('session-restored.png')
}
console.log(`DONE ${results.filter((r) => r.ok).length}/${results.length} PASS`)
