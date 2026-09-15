/**
 * 分歧明细探针：按标题抽真实行，打印文件树采样 / AI works / 代码 works / match 判定对照
 * 用法：cd backend/apps/crossPlatformBackend && pnpm exec tsx ../../../.temp/code-review-dev/inspect-row.mts <标题片段> [条数=3]
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { codeReviewService } from '@/service/Share/CodeReview'
import { sampleTreeForProbe } from './tree-sample.mts'
import type { FileTreeNode } from '@/schema/share/Share'

const HERE = resolve(new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const APP_DIR = resolve(HERE, '../../backend/apps/crossPlatformBackend')
const require = createRequire(resolve(APP_DIR, 'package.json'))
const mysql = require('mysql2/promise')
const env = Object.fromEntries(
  readFileSync(resolve(APP_DIR, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)

const kw = process.argv[2] || '网球王子'
const LIMIT = Number(process.argv[3] || 3)
const conn = await mysql.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME })
const parseMaybe = (v: unknown) => (typeof v === 'string' ? JSON.parse(v as string) : v)
const [rows]: any[] = await conn.query(
  `SELECT id,title,manualMatch,tmdbMeta,fileTree,aiReviewStatus,aiReviewResult FROM share
    WHERE deletedAt IS NULL AND title LIKE ? AND fileTree IS NOT NULL LIMIT ${LIMIT}`,
  [`%${kw}%`]
)
const CATEGORIES = [{ slug: 'pan-resource', name: '网盘资源' }]
for (const row of rows) {
  const tree = parseMaybe(row.fileTree)?.tree as FileTreeNode | null
  const ai = parseMaybe(row.aiReviewResult) || {}
  const meta = parseMaybe(row.tmdbMeta)
  console.log('='.repeat(80))
  console.log(`title: ${row.title} | status=${row.aiReviewStatus} | meta=${meta ? `${meta.title}/${meta.originalTitle}` : 'null'}`)
  console.log('--- 树采样 ---')
  console.log(sampleTreeForProbe(tree))
  const result = codeReviewService.review({
    title: row.title,
    platform: 'QUARK',
    tmdbMeta: meta ? { title: meta.title, originalTitle: meta.originalTitle ?? null, mediaType: meta.mediaType, year: meta.year ?? null } : null,
    tree,
    categories: CATEGORIES
  })
  console.log('--- AI works ---')
  console.log((ai.works || []).map((w: any) => `${w.aiTitle || w.title}`).join(' ∥ ') || '(空)')
  console.log('--- 代码 works ---')
  console.log(result?.works.map((w: any) => `${w.title}${w.seasonNumber ? '[S' + w.seasonNumber + ']' : ''}`).join(' ∥ ') || '(空)')
  console.log(`match AI=${ai.match} 代码=${result?.match}(${result?.matchConfidence}) | 标题=${result?.works[0]?.title!}`)
}
await conn.end()
