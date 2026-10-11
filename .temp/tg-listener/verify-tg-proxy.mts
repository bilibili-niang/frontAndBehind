/** 验证 tg 反代:无签名 401 + 带签名 200(密钥 mysql2 直读 cron_config,不打印) */
process.env.NODE_USE_ENV_PROXY = '1'
process.env.HTTPS_PROXY = 'http://127.0.0.1:7897'
process.env.HTTP_PROXY = 'http://127.0.0.1:7897'
import { createRequire } from 'module'
const appRequire = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const req = appRequire
const fs = await import('node:fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const mysql = appRequire('mysql2/promise')
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME || 'root', password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, connectTimeout: 15000 })
const [rows] = await conn.query("SELECT configValue FROM cron_config WHERE configKey = 'proxy_secret' LIMIT 1")
await conn.end()
let secret = ''
try { secret = JSON.parse((rows as any)[0].configValue) } catch { secret = String((rows as any)[0].configValue) }
console.log('proxy_secret 存在:', secret.length >= 32)

import { createHmac } from 'node:crypto'
const sign = (method: string, path: string, query: string, ts: number) =>
  createHmac('sha256', secret).update(`${method.toUpperCase()}|${path}|${query}|${ts}`).digest('hex')

const ts = Date.now()
const headers = { 'x-proxy-timestamp': String(ts), 'x-proxy-signature': sign('GET', '/s/Netdisk_Movies', '', ts) }
const r1 = await fetch('https://tg.fight4beauty.com/s/Netdisk_Movies').then((r) => r.status).catch((e) => 'ERR:' + e.message.slice(0, 50))
console.log('无签名状态:', r1, '(期望 401)')
const r2 = await fetch('https://tg.fight4beauty.com/s/Netdisk_Movies', { headers }).then(async (r) => {
  const t = await r.text()
  return { status: r.status, hasMsg: t.includes('tgme_widget_message'), len: t.length }
}).catch((e) => 'ERR:' + e.message.slice(0, 50))
console.log('带签名:', JSON.stringify(r2), '(期望 200 + 含消息结构)')
process.exit(0)
