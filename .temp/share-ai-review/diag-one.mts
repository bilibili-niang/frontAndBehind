/** 临时诊断：查指定资源的 works 识别结果 vs 实际文件树（用完可删） */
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

const TARGET = process.argv[2] || '61ecde0fc2c04884b05cb43726c82efc'
const db = (await import(fileUrl('src/config/db.ts'))).default
const row: any = await db.models.Share.findOne({ where: { id: TARGET } })
const s = row?.toJSON()
if (!s) {
  console.log('未找到该资源')
  process.exit(0)
}
console.log('title:', s.title, '| platform:', s.platform, '| aiReviewStatus:', s.aiReviewStatus)
const r = s.aiReviewResult || {}
console.log('worksCount:', r.worksCount, '| match:', r.match, r.matchConfidence)
console.log('keywords:', JSON.stringify(r.keywords))
for (const w of r.works || []) {
  console.log(
    `• ${w.title} | tmdbId:${w.tmdbId} ${w.year ?? ''} ${w.mediaType} | 季:${w.seasons ?? '-'} 集:${w.episodes ?? '-'} | 海报:${w.posterPath ? '✓' : '✗'} 评分:${w.voteAverage ?? '-'} | 证据:${(w.evidence || '').slice(0, 50)}`
  )
}
const ft = s.fileTree
if (ft && ft.tree) {
  const lines: string[] = []
  const walk = (n: any, p: string) => {
    if (lines.length > 300) return
    lines.push(p + (n.type === 'dir' ? n.name + '/' : n.name) + (n.size ? ' [' + Math.round(n.size / 1048576) + 'MB]' : ''))
    if (n.children) for (const c of n.children) walk(c, p + '  ')
  }
  walk(ft.tree, '')
  console.log(`=== fileTree ${lines.length} 行 (fileCount=${ft.fileCount}, truncated=${ft.truncated}) ===`)
  console.log(lines.slice(0, 100).join('\n'))
} else {
  console.log('fileTree: null')
}
process.exit(0)
