/** 统计远程库 share 表 aiReviewStatus 分布（只读） */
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
const Share = db.models.Share
const rows: any[] = await Share.findAll({
  attributes: ['aiReviewStatus', [db.fn('COUNT', db.col('id')), 'cnt']],
  group: ['aiReviewStatus'],
  raw: true
})
let total = 0
for (const r of rows) {
  console.log(`${r.aiReviewStatus ?? '(NULL 未审)'.padEnd(16)} ${r.cnt}`)
  total += Number(r.cnt)
}
console.log('total', total)

// raw SQL 交叉验证：直接点查此前审过的样本 id 与全表分布
const seq = (db as any).sequelize ?? db
const [direct] = await seq.query(
  "SELECT id, aiReviewStatus, aiReviewedAt FROM share WHERE id IN ('85394d6b554b4bcfb2664b7a122d0ae9','5f1cfd16f7944243bcee2413351ebef6')"
)
console.log('direct:', JSON.stringify(direct))
const [dist] = await seq.query('SELECT aiReviewStatus, COUNT(*) AS cnt FROM share GROUP BY aiReviewStatus')
console.log('raw dist:', JSON.stringify(dist))
process.exit(0)
