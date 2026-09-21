// 网络恢复探测 + 自动执行远程写库（间歇断连兜底；每 2 分钟探测，可达后跑 apply --tag remote）
import { execFile } from 'node:child_process'
import net from 'node:net'

const probe = () => new Promise((resolve) => {
  const s = net.connect(23303, '122.51.117.18')
  s.setTimeout(8000)
  s.on('connect', () => { s.end(); resolve(true) })
  s.on('timeout', () => { s.destroy(); resolve(false) })
  s.on('error', () => resolve(false))
})

const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })
const APP = 'backend/apps/crossPlatformBackend'

for (let i = 1; ; i++) {
  const ok = await probe()
  if (ok) {
    console.log(`[${ts()}] 第 ${i} 次探测：远程库可达，开始写库`)
    break
  }
  if (i % 5 === 1) console.log(`[${ts()}] 第 ${i} 次探测：不可达，继续等待`)
  await new Promise((r) => setTimeout(r, 120_000))
}

const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, {
    cwd: APP,
    env: { ...process.env, DATABASE_HOST: '122.51.117.18', DATABASE_PORT: '23303', DATABASE_PASSWORD: 'mysql_azHdJz' },
    maxBuffer: 10 * 1024 * 1024
  }, (err, stdout, stderr) => resolve({ err, out: (stdout || '') + (stderr || '') }))
})

const r1 = await run(process.platform === 'win32' ? '..\..\node_modules\.bin\tsx.cmd' : '../../node_modules/.bin/tsx',
  ['../../../.temp/ai-content-clean/apply.mts', '--tag', 'remote'])
console.log(r1.out.split('\n').filter((l) => l && !l.startsWith('[')).join('\n'))
if (r1.err) { console.error('apply 失败：', r1.err.message); process.exit(1) }
console.log(`[${ts()}] 远程写库完成`)
