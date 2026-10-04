/**
 * 全量重匹配·写库阶段（2026-10-04）：读 results.jsonl 命中项 → share_item 升级/收编写库。
 *
 * 写库语义（与 ItemService.adoptTitleAliasItems 同构）：
 *  A. 目标 e: 条目不存在 → 原地升级：t: 行改写 groupKey/externalSource/externalId/
 *     matchStatus='matched'(conf 0.8)/canonical 标题 + 元数据空位填充
 *  B. 目标 e: 条目已存在（同内容既有 matched 行）→ 收编：M 的全部边过继给 E
 *     （(itemId,shareId) 唯一键冲突时合并 evidence paths 并集后删 M 边），E 元数据空位补齐，硬删 M 行
 * 幂等：重跑安全（matched 行不再处于 notFound，行为空时删除行跳过）。
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/title-clean-rematch/apply.mts [--dry]
 */
import { createRequire } from 'node:module'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

const DIR = 'R:/frontAndBehind/.temp/title-clean-rematch'
const DRY = process.argv.includes('--dry')

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })

  const file = join(DIR, 'results.jsonl')
  if (!existsSync(file)) throw new Error('results.jsonl 不存在——先跑 search-all.mts')
  const hits = readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l)).filter((r: any) => r.ok) as any[]
  console.log(`命中 ${hits.length} 条待写库${DRY ? '（DRY 演练，不写）' : ''}`)

  let upgraded = 0, adopted = 0, edgesMoved = 0, edgesMerged = 0, skipped = 0, conflicted = 0
  for (const h of hits) {
    const gk = `e:${h.externalSource}:${h.externalId}:${Number(h.seasonNumber) > 0 ? h.seasonNumber : 0}`
    const [selfRows] = await conn.query(`SELECT id, matchStatus FROM share_item WHERE id=?`, [h.id])
    const self = (selfRows as any[])[0]
    if (!self) { skipped++; continue }                       // 行已被并/删
    if (self.matchStatus !== 'notFound') { skipped++; continue } // 已被其它链路处理，幂等跳过
    const [existRows] = await conn.query(`SELECT id FROM share_item WHERE groupKey=? AND id<>?`, [gk, h.id])
    const target = (existRows as any[])[0]

    const metaPatch = {
      originalTitle: h.originalTitle ?? null,
      year: h.year ?? null,
      releaseDate: null,
      posterPath: h.posterPath ?? null,
      overview: h.overview || null,
      voteAverage: h.voteAverage ?? null,
      genres: Array.isArray(h.genres) && h.genres.length ? JSON.stringify(h.genres) : null
    }

    if (!target) {
      // A. 原地升级
      if (!DRY) {
        await conn.query(
          `UPDATE share_item SET groupKey=?, title=?, externalSource=?, externalId=?,
             matchStatus='matched', matchConfidence=0.8,
             originalTitle=COALESCE(originalTitle, ?), year=COALESCE(year, ?),
             posterPath=COALESCE(posterPath, ?), overview=COALESCE(NULLIF(overview,''), ?),
             voteAverage=COALESCE(voteAverage, ?), genres=COALESCE(NULLIF(JSON_LENGTH(genres),0), genres)
           WHERE id=?`,
          [gk, h.title, h.externalSource, h.externalId,
           metaPatch.originalTitle, metaPatch.year, metaPatch.posterPath, metaPatch.overview, metaPatch.voteAverage,
           h.id]
        )
        if (metaPatch.genres) {
          await conn.query(`UPDATE share_item SET genres=? WHERE id=? AND (genres IS NULL OR JSON_LENGTH(genres)=0)`, [metaPatch.genres, h.id])
        }
      }
      upgraded++
      continue
    }

    // B. 收编过继
    const [myEdges] = await conn.query(`SELECT id, shareId, evidence FROM share_item_map WHERE itemId=?`, [h.id])
    for (const e of myEdges as any[]) {
      const [dup] = await conn.query(`SELECT id, evidence FROM share_item_map WHERE itemId=? AND shareId=?`, [target.id, e.shareId])
      const dupRow = (dup as any[])[0]
      if (!dupRow) {
        if (!DRY) await conn.query(`UPDATE share_item_map SET itemId=? WHERE id=?`, [target.id, e.id])
        edgesMoved++
      } else {
        // 唯一键冲突：evidence 并集后删旧边
        if (!DRY) {
          const merged = mergeEvidence(dupRow.evidence, e.evidence)
          if (merged) await conn.query(`UPDATE share_item_map SET evidence=? WHERE id=?`, [JSON.stringify(merged), dupRow.id])
          await conn.query(`DELETE FROM share_item_map WHERE id=?`, [e.id])
        }
        edgesMerged++
      }
    }
    // E 元数据空位补齐
    if (!DRY) {
      await conn.query(
        `UPDATE share_item SET originalTitle=COALESCE(originalTitle, ?), year=COALESCE(year, ?),
           posterPath=COALESCE(posterPath, ?), overview=COALESCE(NULLIF(overview,''), ?), voteAverage=COALESCE(voteAverage, ?)
         WHERE id=?`,
        [metaPatch.originalTitle, metaPatch.year, metaPatch.posterPath, metaPatch.overview, metaPatch.voteAverage, target.id]
      )
      if (metaPatch.genres) {
        await conn.query(`UPDATE share_item SET genres=? WHERE id=? AND (genres IS NULL OR JSON_LENGTH(genres)=0)`, [metaPatch.genres, target.id])
      }
      await conn.query(`DELETE FROM share_item WHERE id=?`, [h.id])
    }
    adopted++
  }

  console.log(`\n完成：原地升级 ${upgraded} | 收编 ${adopted}（移边 ${edgesMoved} 合并 ${edgesMerged}）| 跳过 ${skipped} | 唯一冲突处理 ${conflicted}`)
  const [after] = await conn.query(`SELECT matchStatus, COUNT(*) n FROM share_item GROUP BY matchStatus`)
  console.log('matchStatus 分布:', JSON.stringify(after))
  await conn.end()
}

function mergeEvidence(a: unknown, b: unknown): { paths: string[] } | null {
  const pa = (a as any)?.paths ?? []
  const pb = (b as any)?.paths ?? []
  const set: string[] = []
  for (const p of [...pa, ...pb]) {
    const v = String(p ?? '').trim()
    if (v && !set.includes(v) && set.length < 20) set.push(v)
  }
  return set.length ? { paths: set } : null
}

void main()
