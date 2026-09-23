/** 临时：查指定 shareId 的 item 行（回填质检用） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const ids = (process.argv[2] || '').split(',').filter(Boolean)
  const rows = await ShareItem.findAll({ where: { shareId: ids }, raw: true })
  for (const x of rows as any[]) {
    console.log(`${x.shareId.slice(0, 8)} | ${x.title} | S${x.seasonNumber} | ${x.externalSource} ${x.externalId} | ${x.matchStatus} | ${x.year}`)
  }
  console.log(`共 ${rows.length} 行`)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
