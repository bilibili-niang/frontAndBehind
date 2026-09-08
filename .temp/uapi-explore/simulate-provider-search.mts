/**
 * 复现 UapiProvider.search() 完整逻辑：3 站并发 site: 搜索 + fetch_full + extractPanLinks 提链
 * 诊断"从零"任务 fetch_full 开启后 extractedCount=0 的原因
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/simulate-provider-search.mts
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

async function loadUapiConfig() {
  const env = loadEnv('Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME
  })
  const [rows]: any = await conn.execute("SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'")
  await conn.end()
  return JSON.parse(rows[0].configValue).find((p: any) => p.type === 'uapi')
}

const SITE_FILTERS = ['bt.sosoba.org', 'suenen.com', 'aliyunpanba.com']

async function searchOne(apiKey: string, query: string): Promise<{ domain: string; ok: boolean; count: number; withFull: number; links: string[]; error?: string }> {
  try {
    const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ query, limit: 50, page: 1, fetch_full: true }),
      signal: AbortSignal.timeout(20000)
    })
    if (res.status === 429) return { domain: '', ok: false, count: 0, withFull: 0, links: [], error: '429 限流' }
    if (!res.ok) return { domain: '', ok: false, count: 0, withFull: 0, links: [], error: `HTTP ${res.status}` }
    const json: any = await res.json()
    const list = json.data?.results ?? json.results ?? []
    const withFull = list.filter((r: any) => r.full_content && r.full_content.length > 100).length
    // 简化提链：盘链正则
    const linkSet = new Set<string>()
    for (const r of list) {
      const text = `${r.title || ''} ${r.snippet || ''} ${r.full_content || ''}`
      for (const m of text.matchAll(/pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{10,}|pan\.baidu\.com\/s\/[a-zA-Z0-9_-]{8,}|(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]{10,}/gi)) {
        linkSet.add(m[0])
      }
    }
    const domain = list[0] ? (() => { try { return new URL(list[0].url).host } catch { return '?' } })() : '?'
    return { domain, ok: true, count: list.length, withFull, links: [...linkSet] }
  } catch (e: any) {
    return { domain: '', ok: false, count: 0, withFull: 0, links: [], error: e?.message }
  }
}

async function main() {
  const cfg = await loadUapiConfig()
  const apiKey = cfg.config.apiKey
  const q = '从零开始的异世界生活'
  console.log(`关键词: ${q} | fetch_full=true | 3 站并发:`)
  const settled = await Promise.allSettled(SITE_FILTERS.map(d => searchOne(apiKey, `${q} site:${d}`)))
  let totalLinks = new Set<string>()
  settled.forEach((s, i) => {
    if (s.status === 'fulfilled') {
      const r = s.value
      console.log(`  [${SITE_FILTERS[i]}] ${r.ok ? `OK ${r.count} 条(带正文 ${r.withFull})` : `失败: ${r.error}`} | 提链 ${r.links.length}: ${r.links.join(', ') || '(无)'}`)
      r.links.forEach(l => totalLinks.add(l))
    } else {
      console.log(`  [${SITE_FILTERS[i]}] rejected: ${s.reason?.message}`)
    }
  })
  console.log(`\n合计去重盘链 ${totalLinks.size} 条: ${[...totalLinks].join(', ') || '(无)'}`)
}
main().catch(e => { console.error('ERR:', e?.message || e); process.exit(1) })
