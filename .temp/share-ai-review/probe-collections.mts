/**
 * 合集样本探针：查库里疑似合集的资源（标题关键词 + 文件树一级目录数），供试跑 --ids 使用
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-ai-review/probe-collections.mts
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
  throw new Error(`找不到 crossPlatformBackend 根`)
}
const APP_ROOT = findAppRoot()
const requireApp = createRequire(resolve(APP_ROOT, 'package.json'))
requireApp('dotenv').config({ path: resolve(APP_ROOT, '.env') })
const fileUrl = (rel: string) => pathToFileURL(resolve(APP_ROOT, rel.match(/crossPlatformBackend\/(src\/.+)$/)?.[1] ?? rel))

const db = (await import(fileUrl('src/config/db.ts'))).default
const Share = db.models.Share

const { Op } = requireApp('sequelize')
const rows: any[] = await Share.findAll({
  where: {
    status: 0,
    [Op.or]: [
      { title: { [Op.like]: '%合集%' } },
      { title: { [Op.like]: '%系列%' } },
      { title: { [Op.like]: '%蜘蛛侠%' } },
      { title: { [Op.like]: '%漫威%' } },
      { title: { [Op.regexp]: '全[0-9]部|1-[0-9]' } }
    ]
  },
  attributes: ['id', 'title', 'fileTree'],
  limit: 15,
  order: [['createdAt', 'DESC']]
})

for (const r of rows) {
  const s = r.toJSON()
  const topDirs = s.fileTree?.tree?.children?.filter((c: any) => c.type === 'dir').length ?? 0
  console.log(`${s.id}  一级目录${String(topDirs).padStart(3)}  ${(s.title || '').slice(0, 50)}`)
}
console.log(`共 ${rows.length} 条候选`)
process.exit(0)
