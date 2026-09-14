/** 抽查远程库最新审查记录的 aiReviewResult 完整性（只读） */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

function findAppRoot(): string {
  const scriptDir = import.meta.url ? dirname(fileURLToPath(import.meta.url)) : process.cwd()
  const candidates: string[] = []
  let dir = scriptDir
  for (let i = 0; i < 6; i++) {
    candidates.push(resolve(dir, 'backend/apps/crossPlatformBackend'), resolve(dir, 'apps/crossPlatformBackend'), dir)
    dir = dirname(dir)
  }
  for (const c of candidates) {
    if (fs.existsSync(resolve(c, 'src/config/db.ts'))) return c
  }
  throw new Error('找不到 app 根')
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })
const fileUrl = (rel: string) => pathToFileURL(resolve(APP_ROOT, rel.match(/crossPlatformBackend\/(src\/.+)$/)?.[1] ?? rel))

const db = (await import(fileUrl('src/config/db.ts'))).default
const { Op } = requireApp('sequelize')

const row: any = await db.models.Share.findOne({
  where: { aiReviewStatus: { [Op.ne]: null } },
  order: [['aiReviewedAt', 'DESC']]
})
const s = row?.toJSON()
const r = s?.aiReviewResult ?? {}
const works = Array.isArray(r.works) ? r.works : []
console.log('== 最新审查记录 ==')
console.log('title:', (s?.title || '').slice(0, 30), '| status:', s?.aiReviewStatus, '| aiReviewedAt:', s?.aiReviewedAt)
console.log('result keys:', Object.keys(r).join(','))
console.log('works:', works.length, '部')
if (works[0]) {
  console.log('works[0] title:', works[0].title, '| tmdbId:', works[0].tmdbId, '| 海报:', works[0].posterPath ? '✓' : '✗', '| 评分:', works[0].voteAverage ?? '-')
  console.log('works[0] 字段完整性:', Object.keys(works[0]).join(','))
}
const best: any = await db.models.Share.findOne({
  where: { aiReviewStatus: { [Op.ne]: null }, aiReviewResult: { [Op.ne]: null } },
  order: [['aiReviewedAt', 'DESC']]
})
console.log('== 抽 3 条非空 result 样本 ==')
const rows: any[] = await db.models.Share.findAll({
  where: { aiReviewStatus: { [Op.ne]: null } },
  order: [['aiReviewedAt', 'DESC']],
  limit: 3
})
for (const x of rows) {
  const j = x.toJSON()
  console.log(`- ${j.aiReviewStatus?.padEnd(12)} ${(j.title || '').slice(0, 26)} | works=${j.aiReviewResult?.works?.length ?? 0} | ${String(j.aiReviewedAt).slice(0, 19)}`)
}
process.exit(0)
