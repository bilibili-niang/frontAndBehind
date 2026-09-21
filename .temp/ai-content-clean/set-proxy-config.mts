/**
 * T1 领域 API 反代配置写入 cron_config（本地 + 远程各跑一次）。
 * googlebooks_config / rawg_config 只写 host（key 后续有再补 googlebooks_config.apiKey）。
 *
 * §5.4 加固（2026-09-21）：
 *   - 新增 proxy_secret：64 字符 hex（crypto.randomBytes(32)）。脚本自动生成；首次跑打印到 stdout，
 *     之后跑会沿用 DB 已存值（不覆盖）。运维把同一 secret 粘到 CF Dashboard 的 Vars.PROXY_SECRET
 *     给三个反代 Worker（gbooks-proxy / rawg-proxy / bgm-proxy）。
 *   - 三 provider 在 host 是反代域名且 secret 缺失时抛 BusinessError（500），不静默降级直连。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/set-proxy-config.mts   # 本地
 *   NODE_ENV=production DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303 ../../node_modules/.bin/tsx ...         # 远程（服务器宿主，见 run-remote-apply.py 连接参数）
 *
 * 可选环境变量：
 *   PROXY_SECRET=<hex32-char>  指定密钥（不指定则自动生成 32 字节随机 hex；存库后再跑用现有值不覆盖）
 */
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const CronConfigRepository = (
  await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository.js')
).default

const repo = new CronConfigRepository()

await repo.setJson('bangumi_config', { host: 'https://bgm.fight4beauty.com' })
await repo.setJson('googlebooks_config', { host: 'https://gbooks.fight4beauty.com', apiKey: 'AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90' })
await repo.setJson('rawg_config', { host: 'https://rawg.fight4beauty.com', apiKey: 'a7a9f048f544432895472a95bd6f7b70' })

// §5.4 HMAC 密钥：env 指定 > DB 沿用 > 自动生成（首次打印）
const existing = await repo.getJson<string>('proxy_secret', '')
let secret = process.env.PROXY_SECRET?.trim() || existing || randomBytes(32).toString('hex')
if (!existing && !process.env.PROXY_SECRET) {
  console.log(`\n⚠️ 首次写入——proxy_secret 自动生成（请复制到 CF Dashboard Vars.PROXY_SECRET）：')
  console.log(secret)
  console.log('→ gbooks-proxy / rawg-proxy / bgm-proxy 三个 Worker 必须共享同一密钥\n')
} else if (existing && !process.env.PROXY_SECRET) {
  console.log(`proxy_secret 已存在（不覆盖，64-char hex 前 8 位：${existing.slice(0, 8)}…）`)
} else {
  console.log(`proxy_secret 按 env 指定写入（覆盖 DB 旧值；新密钥必须同步更新三个 Worker 的 Vars.PROXY_SECRET）`)
}
await repo.setJson('proxy_secret', secret, '反代 HMAC 验签密钥（§5.4 加固），与 CF Dashboard 反代 Worker Vars.PROXY_SECRET 共享')

const gb = await repo.getJson('googlebooks_config', {})
const rg = await repo.getJson('rawg_config', {})
const ps = await repo.getJson<string>('proxy_secret', '')
console.log('googlebooks_config =', JSON.stringify(gb))
console.log('rawg_config =', JSON.stringify(rg))
console.log('proxy_secret =', ps ? `${ps.slice(0, 8)}…(${ps.length} 字符)` : '(未配置)')

process.exit(0)
