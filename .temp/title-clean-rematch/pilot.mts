/**
 * 试点：清洗→三源搜索→命中率报告（2026-10-04，只读不写库）
 * 策略：每条 notFound 条目按 [清洗主词, 首CJK段, 英文段] 依次查询后端 meta-search-all，
 * 按 kind 匹配候选源（movie/tv→tmdb>youku>bangumi；book→googlebooks；game→RAWG），
 * 验收规则：归一化相等 或 互含（短侧≥2字）且年份不冲突（±1）。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/title-clean-rematch/pilot.mts [样本数=50]
 */
import { createRequire } from 'node:module'
import { cleanTitle } from './clean'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const TOKEN = process.env.PILOT_TOKEN!
const BASE = 'http://localhost:3279'

const norm = (s: string) => String(s ?? '').toLowerCase().replace(/[\s:：,，.。!！?？'’"“”\-_～~｜|·]/g, '')

function firstCjkSeg(main: string): string {
  for (const seg of main.split(/\s+/)) {
    // 允许段内含数字（密室逃生2），但先剥首尾数字前缀（904不死者之王→不死者之王）
    const pure = seg.replace(/^[0-9]+|(?<=[^\d])[0-9]+$/g, '').replace(/[：:，,·]/g, '')
    if (/^[\u4e00-\u9fff]{2,12}$/.test(pure)) return pure
  }
  return ''
}

/** 无 CJK 时的首英文词兜底（Arabesque 1966 UHD → Arabesque） */
function firstLatinWord(main: string): string {
  if (/[\u4e00-\u9fff]/.test(main)) return ''
  for (const seg of main.split(/\s+/)) {
    if (/^[A-Za-z][A-Za-z'’&.:!-]{2,}$/.test(seg)) return seg
  }
  return ''
}

interface SearchItem { externalId: number; source: string; mediaType: string; title: string; originalTitle: string | null; year: number | null }

function acceptable(query: string, itemYear: number | null, cand: SearchItem): boolean {
  const nq = norm(query)
  const ct = norm(cand.title)
  const co = norm(cand.originalTitle ?? '')
  const exact = nq === ct || nq === co
  const contains = (nq.length >= 2 && (ct.includes(nq) || (co && co.includes(nq)))) ||
    (ct.length >= 2 && nq.includes(ct))
  const yearOk = !(itemYear && cand.year && Math.abs(itemYear - cand.year) > 1)
  return (exact || contains) && yearOk
}

async function searchAll(query: string): Promise<Record<string, SearchItem[]>> {
  const res = await fetch(`${BASE}/api/admin/share/meta-search-all?query=${encodeURIComponent(query)}`, {
    headers: { 'Blade-Auth': TOKEN },
    signal: AbortSignal.timeout(20000)
  })
  const j = await res.json() as any
  const out: Record<string, SearchItem[]> = {}
  for (const [src, outcome] of Object.entries(j?.data?.sources ?? {})) {
    out[src] = ((outcome as any)?.results ?? []) as SearchItem[]
  }
  return out
}

const SOURCE_ORDER: Record<string, string[]> = {
  movie: ['tmdb', 'youku', 'bangumi'],
  tv: ['tmdb', 'youku', 'bangumi'],
  book: ['googlebooks'],
  game: ['game']
}

async function tryItem(item: { id: string; title: string; kind: string; seasonNumber: number }) {
  const c = cleanTitle(item.title)
  const queries = [...new Set([c.main, firstCjkSeg(c.main), c.english, firstLatinWord(c.main)])].filter(q => q && q.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '').length >= 2)
  for (const q of queries) {
    const results = await searchAll(q)
    const order = SOURCE_ORDER[item.kind] ?? []
    for (const src of order) {
      for (const cand of results[src] ?? []) {
        if (item.kind === 'movie' && cand.mediaType !== 'movie') continue
        if (item.kind === 'tv' && cand.mediaType !== 'tv') continue
        if (acceptable(q, c.year, cand)) {
          return { ok: true, item, query: q, cand, src }
        }
      }
    }
  }
  return { ok: false, item, queries }
}

async function main() {
  const limit = Number(process.argv[2] ?? 50)
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  // 分层抽样：movie/tv/book/game 按 30/30/4/6-ish 比例（近似真实分布）
  const [m] = await conn.query(`SELECT id,title,kind,seasonNumber FROM share_item WHERE matchStatus='notFound' AND kind='movie' ORDER BY RAND(42) LIMIT ?`, [Math.round(limit * 0.5)])
  const [t] = await conn.query(`SELECT id,title,kind,seasonNumber FROM share_item WHERE matchStatus='notFound' AND kind='tv' ORDER BY RAND(42) LIMIT ?`, [Math.round(limit * 0.3)])
  const [b] = await conn.query(`SELECT id,title,kind,seasonNumber FROM share_item WHERE matchStatus='notFound' AND kind='book' ORDER BY RAND(42) LIMIT 4`)
  const [g] = await conn.query(`SELECT id,title,kind,seasonNumber FROM share_item WHERE matchStatus='notFound' AND kind='game' ORDER BY RAND(42) LIMIT 6`)
  const items = [...(m as any[]), ...(t as any[]), ...(b as any[]), ...(g as any[])]
  await conn.end()
  console.log(`试点样本 ${items.length} 条（movie/tv/book/game 分层）\n`)

  const results: Array<{ ok: boolean; item: any; query?: string; cand?: any; src?: string; queries?: string[] }> = []
  const CONC = 5
  for (let i = 0; i < items.length; i += CONC) {
    const batch = items.slice(i, i + CONC)
    const rs = await Promise.all(batch.map(it => tryItem(it)))
    results.push(...rs)
    for (const r of rs) {
      if (r.ok) console.log(`✓ [${r.item.kind}] "${r.item.title.slice(0, 28)}" → q="${r.query}" → ${r.src}: ${r.cand.title} (${r.cand.year})`)
      else console.log(`✗ [${r.item.kind}] "${r.item.title.slice(0, 28)}" → 尝试: ${(r.queries ?? []).join(' | ').slice(0, 60)}`)
    }
    process.stdout.write(`-- ${Math.min(i + CONC, items.length)}/${items.length}\n`)
  }

  const byKind: Record<string, [number, number]> = {}
  for (const r of results) {
    const k = r.item.kind
    byKind[k] = byKind[k] ?? [0, 0]
    byKind[k][1]++
    if (r.ok) byKind[k][0]++
  }
  console.log('\n==== 命中率 ====')
  let hit = 0
  for (const r of results) if (r.ok) hit++
  for (const [k, [h, n]] of Object.entries(byKind)) console.log(`  ${k}: ${h}/${n}`)
  console.log(`  总计: ${hit}/${results.length} (${Math.round(hit / results.length * 100)}%)`)
}

void main()
