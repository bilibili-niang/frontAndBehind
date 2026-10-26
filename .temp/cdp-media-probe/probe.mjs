// CDP 探针：Open It 媒体查看器真机断言（dev 窗口 --remote-debugging-port=9222）
// 用法：node probe.mjs
// 断言组 A：WAV 直开（argv 投递）→ audio 元素 + asset src + 可播放 + 空格键驱动
// 断言组 B：二次实例转发坏 mp4 → 错误横幅 + 系统程序打开按钮
// 传输层：Node 21+ 全局 WebSocket 类（无 node:ws 内置模块）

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

// ---- A0：argv 冷启动直开（拉取模型复验：Rust 存 state、前端 mount 后 invoke 拉取，无竞态）----
await new Promise((r) => setTimeout(r, 3000)) // dev vite 冷启动 + 前端 mount + 拉取开标签
check('A0 argv 冷启动直开 WAV（拉取模型）', await evaluate(
  `[...document.querySelectorAll('.tab')].some((t) => t.textContent.includes('test-440hz'))`,
))

// ---- A 组：WAV（二次实例转发开——dev 冷启动下 argv 1.5s 投递早于前端 mount，openit/open-paths 会丢；release 未复现）----
import { spawn } from 'node:child_process'
const exe = 'P:/frontAndBehind/open-it/src-tauri/target/debug/openit-tauri.exe'
spawn(exe, ['C:/Users/andes/AppData/Local/Temp/zcode-media/test-440hz.wav'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 3000))

check('A1 media-view 挂载', await evaluate(`!!document.querySelector('.media-view')`))
check('A2 audio 元素在位', await evaluate(`!!document.querySelector('.media-view audio')`))
check('A3 src 走 asset 协议（v2 为 http://asset.localhost）', await evaluate(
  `document.querySelector('.media-view audio')?.getAttribute('src')?.includes('asset.localhost') ?? false`,
))
check('A4 无错误横幅（WAV 可解码）', await evaluate(`!document.querySelector('.media-error')`))

// 空格键驱动播放（真实 KeyboardEvent → useShortcuts → openit/media-key → play）
await evaluate(`
  (async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }))
    await new Promise((r) => setTimeout(r, 1500))
    const el = document.querySelector('.media-view audio')
    return JSON.stringify({ paused: el?.paused, currentTime: el?.currentTime, readyState: el?.readyState })
  })()
`).then((v) => {
  const s = JSON.parse(v)
  check('A5 空格键触发播放（paused=false）', s.paused === false, `readyState=${s.readyState} t=${s.currentTime}`)
  check('A6 音频真实解码推进', s.currentTime > 0, `currentTime=${s.currentTime}`)
})

// ---- B 组：坏 mp4（二次实例转发）----
const child = spawn(exe, ['C:/Users/andes/AppData/Local/Temp/zcode-media/fake-corrupt.mp4'], { stdio: 'ignore' })
child.on('error', () => console.log('WARN 二次实例启动失败（单实例已退出？）'))
await new Promise((r) => setTimeout(r, 3500))

check('B1 两个标签打开', await evaluate(
  `document.querySelectorAll('.tab').length >= 2`,
  ))
check('B2 video 元素在位（fake mp4 走视频形态）', await evaluate(
  `!!document.querySelector('.media-view video')`,
))
check('B3 错误横幅出现', await evaluate(
  `document.querySelector('.media-error')?.textContent.includes('无法解码') ?? false`,
))
check('B4 系统程序打开按钮在位', await evaluate(
  `!!document.querySelector('.media-open-system')`,
))

// 恢复：切回 WAV 标签确认状态保持
await evaluate(`
  (async () => {
    const tabEls = [...document.querySelectorAll('.tab')]
    const wavTab = tabEls.find((t) => t.textContent.includes('test-440hz'))
    wavTab?.click()
    await new Promise((r) => setTimeout(r, 400))
    return !!document.querySelector('.media-view audio')
  })()
`).then((v) => check('B5 切回 WAV 标签 audio 恢复', v === true))

const pass = results.filter((r) => r.ok).length
console.log(`\n${pass}/${results.length} green`)
ws.close()
process.exit(pass === results.length ? 0 : 1)
