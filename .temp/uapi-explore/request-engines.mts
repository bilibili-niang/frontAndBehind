/**
 * 请求 uapis.cn 的 GET /api/v1/search/engines（获取搜索引擎配置）看真实返回结构
 * 鉴权：与项目 uapiProvider.ts 一致，Authorization: Bearer <apiKey>
 * apiKey 来源：cron_config 表 pan_crawl_search_providers 中 type=uapi 的条目（不打印明文）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/request-engines.mts
 */
import fs from 'fs'
import { createRequire } from 'module'

const appRequire = createRequire('Z:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = appRequire('mysql2/promise')

function loadEnv(file: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf-8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return out
}

async function loadUapiApiKey(): Promise<{ apiKey: string; id: string }> {
  const env = loadEnv('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME
  })
  const [rows]: any = await conn.execute("SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'")
  await conn.end()
  const list = JSON.parse(rows[0].configValue)
  const uapi = list.find((p: any) => p.type === 'uapi')
  if (!uapi?.config?.apiKey) throw new Error('未找到 uapi provider 或其 apiKey')
  return { apiKey: uapi.config.apiKey, id: uapi.id }
}

async function main() {
  const { apiKey, id } = await loadUapiApiKey()
  console.log(`使用 provider: ${id}, apiKey 长度 ${apiKey.length}（不打印明文）`)

  const res = await fetch('https://uapis.cn/api/v1/search/engines', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${apiKey}`
    },
    signal: AbortSignal.timeout(20000)
  })
  console.log(`HTTP ${res.status} ${res.statusText}`)
  const text = await res.text()
  try {
    const json = JSON.parse(text)
    console.log('响应 JSON:')
    console.log(JSON.stringify(json, null, 2))
  } catch {
    console.log('响应非 JSON，原文前 2000 字符:')
    console.log(text.slice(0, 2000))
  }
}
main().catch(e => { console.error('ERR:', e?.message || e); process.exit(1) })
