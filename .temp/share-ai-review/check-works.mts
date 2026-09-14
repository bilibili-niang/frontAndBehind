/** 临时：检查最新 jsonl 中 works 的 TMDB 命中率与字段完整性（用完可删） */
import fs from 'node:fs'
import { readdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = dirname(fileURLToPath(import.meta.url))
const latest = readdirSync(dir).filter((f) => f.startsWith('review-log-')).sort().pop()!
const lines = fs.readFileSync(resolve(dir, latest), 'utf8').trim().split('\n')
for (const l of lines) {
  const d = JSON.parse(l)
  if (!d.result || d.result.worksCount < 2) continue
  console.log('==', d.title, 'works:', d.result.worksCount)
  for (const w of d.result.works) {
    const hit = !w.notFound && w.tmdbId > 0
    console.log(
      `  [${hit ? 'tmdb:' + w.tmdbId : '未命中'}] ${w.title} | ${w.mediaType} ${w.year ?? ''} | 海报:${w.posterPath ? '✓' : '✗'} 背景:${w.backdropPath ? '✓' : '✗'} 简介:${(w.overview || '').length}字 评分:${w.voteAverage ?? '-'} 类型:[${(w.genres || []).join(',')}] 原文名:${w.originalTitle ?? '-'}`
    )
  }
}
