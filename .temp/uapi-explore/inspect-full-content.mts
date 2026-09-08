/**
 * 检查 fetch_full 返回的 full_content 成色：
 * 1) 长度/结构（是否截断、markdown 格式）
 * 2) 盘链在其中以什么形态存在（与直接抓 HTML 对比是否遗漏）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/uapi-explore/inspect-full-content.mts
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
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT || 3306),
    user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME
  })
  const [rows]: any = await conn.execute("SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'")
  await conn.end()
  return JSON.parse(rows[0].configValue).find((p: any) => p.type === 'uapi')?.config?.apiKey
}

const PAN_RE = /pan\.quark\.cn\/s\/[a-zA-Z0-9_-]+|pan\.baidu\.com\/s\/[a-zA-Z0-9_-]+|(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]+|115\.com\/s\/[a-zA-Z0-9_-]+|123pan\.com\/s\/[a-zA-Z0-9_-]+/gi

async function main() {
  const apiKey = await loadUapiApiKey()
  const body = { query: '从零开始的异世界生活', site: 'suenen.com', limit: 3, page: 1, fetch_full: true }
  const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  })
  const json: any = await res.json()
  const list = json.data?.results ?? json.results ?? []
  console.log(`HTTP ${res.status}, 返回 ${list.length} 条\n`)

  for (const r of list.slice(0, 3)) {
    const fc: string = r.full_content || ''
    console.log(`=== ${r.url}`)
    console.log(`    full_content: ${fc.length} 字符 | snippet: ${(r.snippet || '').length} 字符`)
    const fcLinks = [...new Set(fc.match(PAN_RE) || [])]
    console.log(`    full_content 盘链 ${fcLinks.length} 条: ${fcLinks.slice(0, 5).join(' , ') || '(无)'}`)
    // markdown 链接形态统计
    const mdLinks = fc.match(/\[[^\]]{0,40}\]\(https?:\/\/[^)]+\)/g) || []
    console.log(`    markdown链接 ${mdLinks.length} 个, 样例: ${mdLinks.slice(0, 2).join(' | ').slice(0, 160)}`)
    // 首尾片段（判断是否截断）
    console.log(`    开头: ${fc.slice(0, 150).replace(/\s+/g, ' ')}`)
    console.log(`    结尾: ${fc.slice(-120).replace(/\s+/g, ' ')}`)
    console.log('')
  }

  // 对比：直接抓 HTML 里的盘链（选第一条结果）
  const target = list[0]
  if (target) {
    const pageRes = await fetch(target.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36' },
      signal: AbortSignal.timeout(15000)
    })
    const html = await pageRes.text()
    const htmlLinks = [...new Set(html.match(PAN_RE) || [])]
    console.log(`=== 对比 ${target.url}`)
    console.log(`    HTML ${html.length} 字符, 盘链 ${htmlLinks.length} 条: ${htmlLinks.slice(0, 5).join(' , ') || '(无)'}`)
    const fcLinks = [...new Set((target.full_content || '').match(PAN_RE) || [])]
    const missed = htmlLinks.filter(l => !fcLinks.includes(l))
    console.log(`    full_content 漏掉的: ${missed.length ? missed.join(' , ') : '(无遗漏)'}`)
  }
}
main().catch(e => { console.error('ERR:', e?.message || e); process.exit(1) })
