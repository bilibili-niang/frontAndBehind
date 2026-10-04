/**
 * 全量重匹配·搜索阶段（2026-10-04）：notFound 条目 → 清洗 → 三源搜索 → 验收 → matches.jsonl
 * 断点续跑：results.jsonl 记录已处理 id（命中+未命中），重跑自动跳过。
 * 用法：cd backend/apps/crossPlatformBackend && PILOT_TOKEN=... npx tsx ../../../.temp/title-clean-rematch/search-all.mts
 */
import { createRequire } from 'node:module'
import { readFileSync, existsSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanTitle } from './clean'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const DIR = 'R:/frontAndBehind/.temp/title-clean-rematch'
const TOKEN = process.env.PILOT_TOKEN!
const BASE = 'http://localhost:3279'
const CONC = Number(process.env.SEARCH_CONC ?? 5)

const norm = (s: string) => String(s ?? '').toLowerCase().replace(/[\s:：,，.。!！?？'’"“”\-_～~｜|·]/g, '')
const firstCjkSeg = (main: string): string => {
  for (const seg of main.split(/\s+/)) {
    const pure = seg.replace(/^[0-9]+|(?<=[^\d])[0-9]+$/g, '').replace(/[：:，,·]/g, '')
    if (/^[\u4e00-\u9fff]{2,12}$/.test(pure)) return pure
  }
  return ''
}
const firstLatinWord = (main: string): string => {
  if (/[\u4e00-\u9fff]/.test(main)) return ''
  for (const seg of main.split(/\s+/)) if (/^[A-Za-z][A-Za-z'’&.:!-]{2,}$/.test(seg)) return seg
  return ''
}

interface Cand { externalId: number; source: string; mediaType: string; title: string; originalTitle: string | null; year: number | null; posterPath: string | null; overview: string; voteAverage: number | null; genres: string[] }

/** 残渣/泛词黑名单（清洗后可能残留的题材词、标记词——作为查询词只会错配） */
const JUNK_QUERIES = new Set(['漫画', '搞笑', '韩剧', '美剧', '港剧', '日剧', '最新', '集完', '合集',
  '国语', '中字', '电影', '电视剧', '剧场版', '动漫', '动画', '全集', '完结', '连载', '高清', '影视', '资源'])

/** 查询词门槛：≥2 个 CJK 或 ≥4 个拉丁字母（纯数字/单字词不搜） */
function queryValid(q: string): boolean {
  const cjk = (q.match(/[\u4e00-\u9fff]/g) ?? []).length
  const latin = (q.match(/[A-Za-z]/g) ?? []).length
  if (JUNK_QUERIES.has(norm(q))) return false
  return cjk >= 2 || latin >= 4
}

function acceptable(q: string, itemYear: number | null, cand: Cand): boolean {
  const nq = norm(q)
  const ct = norm(cand.title)
  const co = norm(cand.originalTitle ?? '')
  // game（RAWG）为英文库：中文查询无法比对标题，放行 originalTitle 与英文查询互含（≥4 拉丁）
  if (cand.source === 'game') {
    return !!co && nq.length >= 4 && (co.includes(nq) || nq.includes(co))
  }
  const exact = nq === ct || nq === co
  // 互含收紧（2026-10-04 实测 6% 误命中后）：短侧门槛 CJK≥3 / 拉丁≥4，
  // 精确等值仍允许 ≥2（"风声"这类两字片名只能精确匹配）
  const hasCjk = /[\u4e00-\u9fff]/.test(nq)
  const minLen = hasCjk ? 3 : 4
  const shorter = Math.min(nq.length, ct.length)
  const contains = shorter >= minLen && ((ct.length >= minLen && ct.includes(nq)) || (!!co && co.length >= minLen && co.includes(nq)) || (nq.length >= minLen && nq.includes(ct)))
  const yearOk = !(itemYear && cand.year && Math.abs(itemYear - cand.year) > 1)
  return (exact || contains) && yearOk
}

const SOURCE_ORDER: Record<string, string[]> = {
  movie: ['tmdb', 'youku', 'bangumi'],
  tv: ['tmdb', 'youku', 'bangumi'],
  book: ['googlebooks'],
  game: ['game']
}
const EXT_SOURCE: Record<string, string> = { tmdb: 'tmdb', youku: 'youku', bangumi: 'bangumi', googlebooks: 'googlebooks', game: 'rawg' }

async function searchAll(q: string): Promise<Record<string, Cand[]>> {
  const res = await fetch(`${BASE}/api/admin/share/meta-search-all?query=${encodeURIComponent(q)}`, {
    headers: { 'Blade-Auth': TOKEN },
    signal: AbortSignal.timeout(25000)
  })
  const j = await res.json() as any
  const out: Record<string, Cand[]> = {}
  for (const [src, o] of Object.entries(j?.data?.sources ?? {})) out[src] = ((o as any)?.results ?? []) as Cand[]
  return out
}

async function matchItem(item: { id: string; title: string; kind: string; seasonNumber: number }) {
  const c = cleanTitle(item.title)
  const queries = [...new Set([c.main, firstCjkSeg(c.main), c.english, firstLatinWord(c.main)])].filter(queryValid)
  for (const q of queries) {
    let results: Record<string, Cand[]>
    try {
      results = await searchAll(q)
    } catch {
      continue // 单查询失败（超时）试下一个词
    }
    for (const src of SOURCE_ORDER[item.kind] ?? []) {
      for (const cand of results[src] ?? []) {
        if (item.kind === 'movie' && cand.mediaType !== 'movie') continue
        if (item.kind === 'tv' && cand.mediaType !== 'tv') continue
        if (acceptable(q, c.year, cand)) {
          return {
            id: item.id, ok: true, query: q,
            externalSource: EXT_SOURCE[src], externalId: String(cand.externalId),
            kind: item.kind, seasonNumber: item.seasonNumber,
            title: cand.title, originalTitle: cand.originalTitle, year: cand.year,
            posterPath: cand.posterPath, overview: cand.overview, voteAverage: cand.voteAverage,
            genres: cand.genres, source: src
          }
        }
      }
    }
  }
  return { id: item.id, ok: false, title: item.title, kind: item.kind }
}

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  const [rows] = await conn.query(`SELECT id,title,kind,seasonNumber FROM share_item WHERE matchStatus='notFound' AND kind IN ('movie','tv','book','game') ORDER BY id`)
  const items = rows as any[]
  await conn.close()

  const done = new Set<string>()
  const resFile = join(DIR, 'results.jsonl')
  if (existsSync(resFile)) {
    for (const line of readFileSync(resFile, 'utf8').split('\n')) {
      if (!line.trim()) continue
      try { done.add(JSON.parse(line).id) } catch { /* 跳过残行 */ }
    }
  }
  const todo = items.filter(it => !done.has(it.id))
  console.log(`总计 ${items.length}，已完成 ${done.size}，本次处理 ${todo.length}`)

  let processed = 0
  const t0 = Date.now()
  for (let i = 0; i < todo.length; i += CONC) {
    const batch = todo.slice(i, i + CONC)
    const rs = await Promise.all(batch.map(it => matchItem(it)))
    for (const r of rs) {
      appendFileSync(resFile, JSON.stringify(r) + '\n')
      processed++
      if (r.ok) {
        const m = r as any
        console.log(`✓ ${m.externalSource}:${m.externalId} ${m.title} (${m.year}) ← "${(m.query ?? '').slice(0, 20)}"`)
      }
    }
    const rate = processed / ((Date.now() - t0) / 1000)
    if ((i / CONC) % 10 === 0) console.log(`-- 进度 ${i + batch.length}/${todo.length}（${rate.toFixed(1)}条/s，预计剩余 ${Math.round((todo.length - i - batch.length) / Math.max(rate, 0.1) / 60)} 分钟）`)
  }
  console.log('搜索阶段完成')
}

void main()
