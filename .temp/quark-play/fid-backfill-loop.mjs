/**
 * 夸克存量树补 fid 后台循环（2026-10-06）
 *
 * 用途：一次性清空「有树但缺 fid」的夸克存量（findNoFidRows 队列），配合
 * treeRefresh job 的 noFid 优先级（每批定量 200，服务端串行 + 800ms 间隔防风控）。
 * 循环逻辑：每 60s 调一次 cron execute（服务全局单任务锁——批次进行中自动复用，
 * 跑完自动开新批）→ 查库余量 → 清零退出。
 * 网络重试：dev 后端 nodemon 重启窗口 ECONNREFUSED 不崩，重试等恢复（tree-dead-purge 坑）。
 * 退出后长期节流交给已启用的 treeRefresh 定时任务（每 2 小时）兜底。
 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const Sequelize = require('sequelize')
const dotenv = require('dotenv')
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })

const BASE = 'http://localhost:3279'
const JOB_ID = 'aa3a82c307b04c56bb71d6ec2d4612e5'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function withRetry(fn, tag, attempts = 10) {
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn()
    } catch (e) {
      console.log(`[${new Date().toISOString()}] ${tag} 第 ${i}/${attempts} 次失败（${e.message}），30s 后重试`)
      await sleep(30000)
    }
  }
  throw new Error(`${tag} 连续失败 ${attempts} 次`)
}

async function login() {
  const res = await fetch(`${BASE}/api/user/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // 用 icestone 触发：任务进度回执投递给触发人——admin 触发的话用户（icestone）看不到进度
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }),
  })
  const body = await res.json()
  const token = body?.data?.token || body?.data?.bladeAuth
  if (!token) throw new Error('登录失败: ' + JSON.stringify(body).slice(0, 120))
  return token
}

async function remaining(seq) {
  const [rows] = await seq.query(`
    SELECT SUM(fileTree NOT LIKE '%"fid"%') AS n
    FROM share
    WHERE platform='QUARK' AND fileTree IS NOT NULL AND deletedAt IS NULL
      AND linkStatus IN (1, 0)`)
  return Number(rows[0].n)
}

const seq = new Sequelize(process.env.DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306), dialect: 'mysql', logging: false,
})

const token = await withRetry(login, 'login')
console.log(`[${new Date().toISOString()}] 登录成功，开始循环`)

for (let round = 1; ; round++) {
  const n = await withRetry(() => remaining(seq), 'remaining')
  console.log(`[${new Date().toISOString()}] 第 ${round} 轮：noFid 余量 ${n}`)
  if (n === 0) {
    console.log(`[${new Date().toISOString()}] 存量 fid 已全部补齐，退出（后续由 treeRefresh 定时任务兜底）`)
    break
  }
  await withRetry(async () => {
    // 直调 refresh API（scope=noFid + 4 道并发）——比 execute（串行 job）快约 4 倍
    const res = await fetch(`${BASE}/api/share/file-tree/refresh`, {
      method: 'POST',
      headers: { 'Blade-Auth': token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'noFid', limit: 200, concurrency: 4 }),
    })
    const body = await res.json()
    if (body?.code !== 200) throw new Error('refresh 非 200: ' + JSON.stringify(body).slice(0, 120))
  }, 'refresh')
  await sleep(60000)
}
await seq.close()
process.exit(0)
