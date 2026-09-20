/**
 * 旧判定 jsonl → 当前库 filmId 重映射（2026-09-20 夜）。
 *
 * 背景：本地库被恢复到清洗前状态（share_film 三列丢失、film.id 与打判定时不同源），
 * content-type-judgments-2026-09-20.jsonl 的 filmId 全部失配（apply 输出「film 行缺失 1730」）。
 * 判定内容（filmTitle/tmdbId/kind/confidence）仍有效——按 (shareId, filmTitle, tmdbId)
 * 在当前库重解析 filmId/mapId，输出 content-type-judgments-2026-09-20-local2.jsonl。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/remap-judgments.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

const DAY = '2026-09-20'
const OUT_TAG = '-local2'
const srcPath = path.resolve(__dirname, 'report', `content-type-judgments-${DAY}.jsonl`)
const outPath = path.resolve(__dirname, 'report', `content-type-judgments-${DAY}${OUT_TAG}.jsonl`)

const judgments: Array<Record<string, any>> = fs
  .readFileSync(srcPath, 'utf-8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l))

const ShareFilm = db.models.ShareFilm
const ShareFilmMap = db.models.ShareFilmMap

// 当前库全量边 + film 标题（9852 量级，一次载入）
const maps = (await ShareFilmMap.findAll({
  attributes: ['id', 'shareId', 'filmId'],
})) as any[]
const films = (await ShareFilm.findAll({
  attributes: ['id', 'title', 'tmdbId'],
})) as any[]
const filmById = new Map<string, { title: string; tmdbId: number }>()
for (const f of films) filmById.set(f.id, { title: f.title, tmdbId: Number(f.tmdbId) })

// (shareId, filmTitle, tmdbId) -> { mapId, filmId }
const byKey = new Map<string, { mapId: string; filmId: string }>()
for (const m of maps) {
  const f = filmById.get(m.filmId)
  if (!f) continue
  const key = `${m.shareId}|${f.title}|${f.tmdbId}`
  if (!byKey.has(key)) byKey.set(key, { mapId: m.id, filmId: m.filmId })
}

let mapped = 0
let missing = 0
let conflict = 0
const outLines: string[] = []
for (const j of judgments) {
  const key = `${j.shareId}|${j.filmTitle}|${j.tmdbId}`
  const hit = byKey.get(key)
  if (!hit) {
    missing++
    continue
  }
  // 唯一性校验：同 key 多 map 行（同 share 同 film 重复边理论上被唯一键防住，防御性统计）
  mapped++
  outLines.push(
    JSON.stringify({
      ...j,
      mapId: hit.mapId,
      filmId: hit.filmId,
    }),
  )
}

// 冲突统计：同 key 是否唯一
const keyCounts = new Map<string, number>()
for (const m of maps) {
  const f = filmById.get(m.filmId)
  if (!f) continue
  const key = `${m.shareId}|${f.title}|${f.tmdbId}`
  keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1)
}
conflict = [...keyCounts.values()].filter((n) => n > 1).length

console.log(`判定 ${judgments.length} 条：映射成功 ${mapped}，当前库缺失 ${missing}；当前库重复 key ${conflict}`)
fs.writeFileSync(outPath, outLines.join('\n') + '\n', 'utf-8')
console.log(`已写出 ${outPath}`)

process.exit(0)
