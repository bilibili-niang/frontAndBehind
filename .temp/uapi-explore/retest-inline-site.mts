/**
 * 复核实验：完全复刻项目 uapiProvider 的请求参数（limit=50 + query 内嵌 site:），
 * 验证 verify-params.mts 实验 2a 的 HTTP 500 是偶发还是稳定复现
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/retest-inline-site.mts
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

async function loadUapiApiKey(): Promise<string> {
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
  return list.find((p: any) => p.type === 'uapi')?.config?.apiKey
}

async function main() {
  const apiKey = await loadUapiApiKey()
  const q = '从零开始的异世界生活'
  for (const domain of ['suenen.com', 'bt.sosoba.org']) {
    // 与 uapiProvider.searchAggregate 完全一致的 body：query 内嵌 site: + limit=50
    const body = { query: `${q} site:${domain}`, limit: 50, page: 1 }
    const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    })
    const text = await res.text()
    let info = text.slice(0, 200)
    let domains = ''
    try {
      const json = JSON.parse(text)
      const list = json.data?.results ?? json.results ?? []
      domains = [...new Set(list.map((r: any) => { try { return new URL(r.url).host } catch { return '?' } }))].join(',')
      info = `返回 ${list.length} 条`
    } catch { /* keep raw */ }
    console.log(`[${domain}] HTTP ${res.status} | ${info} | 域名: ${domains}`)
  }
}
main().catch(e => { console.error('ERR:', e?.message || e); process.exit(1) })
