/**
 * 置空 AI 审查三列（重置旧审查数据，只动 aiReviewStatus/aiReviewResult/aiReviewedAt，不碰资源其他字段）
 * 范围：reviewed-ids.txt 中记录的 id（缺省 = 该文件全部 id）
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-ai-review/reset-review.mts
 */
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

const REVIEWED_FILE = resolve(dirname(fileURLToPath(import.meta.url)), 'reviewed-ids.txt')
const ids = fs
  .readFileSync(REVIEWED_FILE, 'utf8')
  .split('\n')
  .map((l) => l.trim().split(/\s+/)[0])
  .filter(Boolean)
console.log(`[plan] 待置空 ${ids.length} 条（仅 aiReviewStatus/aiReviewResult/aiReviewedAt 三列 → NULL）`)

const db = (await import(fileUrl('src/config/db.ts'))).default
const Share = db.models.Share
const { Op } = requireApp('sequelize')
const [affected] = await Share.update(
  { aiReviewStatus: null, aiReviewResult: null, aiReviewedAt: null },
  { where: { id: { [Op.in]: ids } } }
)
console.log(`[done] 已置空 ${affected} 条`)
process.exit(0)
