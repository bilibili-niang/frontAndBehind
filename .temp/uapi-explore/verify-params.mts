/**
 * uapi 行为验证实验（小消耗：limit=5，共 4 次聚合搜索请求）
 * 实验 1：page=1 vs page=2 翻页是否有效（返回不同结果？）
 * 实验 2：query 内嵌 "site:域名" vs 独立 site 参数，站内搜索哪种生效
 * 实验 3：fetch_full=true 是否返回正文字段
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/verify-params.mts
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
  const uapi = list.find((p: any) => p.type === 'uapi')
  if (!uapi?.config?.apiKey) throw new Error('未找到 uapi provider apiKey')
  return uapi.config.apiKey
}

const AGGREGATE_URL = 'https://uapis.cn/api/v1/search/aggregate'

interface UapiItem { title?: string; url?: string; snippet?: string; domain?: string; source?: string }
interface UapiResp { code?: string; message?: string; total_results?: number; results?: UapiItem[]; data?: { results?: UapiItem[]; sources?: any[] } }

async function aggregate(apiKey: string, body: Record<string, unknown>): Promise<UapiResp> {
  const res = await fetch(AGGREGATE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  })
  const json = await res.json() as UapiResp
  return { ...json, code: res.status !== 200 ? `HTTP_${res.status}` : json.code } as UapiResp
}

function summarize(label: string, resp: UapiResp, fullKeys: string[] = []) {
  const list = resp.data?.results ?? resp.results ?? []
  const urls = list.map(r => {
    try { const u = new URL(r.url || ''); return u.host + u.pathname.slice(0, 40) } catch { return (r.url || '').slice(0, 50) }
  })
  console.log(`\n== ${label} == code=${resp.code} total=${resp.total_results ?? '?'} 返回 ${list.length} 条`)
  urls.slice(0, 6).forEach((u, i) => console.log(`   ${i + 1}. ${u}`))
  const domains = [...new Set(list.map(r => { try { return new URL(r.url || '').host } catch { return '?' } }))]
  console.log(`   域名分布: ${domains.join(', ')}`)
  if (fullKeys.length) console.log(`   额外字段: ${fullKeys.join(', ')} | snippet长度样本: ${list.slice(0, 3).map(r => (r.snippet || '').length).join('/')}`)
}

async function main() {
  const apiKey = await loadUapiApiKey()
  const q = '从零开始的异世界生活'

  // 实验 1：翻页
  const p1 = await aggregate(apiKey, { query: q, limit: 5, page: 1 })
  summarize('实验1a: page=1', p1)
  const p2 = await aggregate(apiKey, { query: q, limit: 5, page: 2 })
  summarize('实验1b: page=2', p2)

  // 实验 2：site 语法
  const inline = await aggregate(apiKey, { query: `${q} site:suenen.com`, limit: 5, page: 1 })
  summarize('实验2a: query内嵌 site:', inline)
  const standalone = await aggregate(apiKey, { query: q, site: 'suenen.com', limit: 5, page: 1 })
  summarize('实验2b: 独立site参数', standalone)

  // 实验 3：fetch_full
  const full = await aggregate(apiKey, { query: q, site: 'suenen.com', limit: 2, page: 1, fetch_full: true })
  const list = full.data?.results ?? full.results ?? []
  const extraKeys = [...new Set(list.flatMap(r => Object.keys(r)))].filter(k => !['title', 'url', 'snippet', 'domain', 'source', 'position', 'score'].includes(k))
  summarize('实验3: fetch_full=true', full, extraKeys)
  if (list[0]) {
    for (const k of extraKeys) {
      const v = (list[0] as any)[k]
      console.log(`   字段 ${k}: ${typeof v} ${typeof v === 'string' ? `长度${v.length} 预览:${v.slice(0, 120).replace(/\s+/g, ' ')}` : JSON.stringify(v)?.slice(0, 100)}`)
    }
  }
}
main().catch(e => { console.error('ERR:', e?.message || e); process.exit(1) })
