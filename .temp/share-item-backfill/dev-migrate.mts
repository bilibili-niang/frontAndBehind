/** 临时：dev 库 share_item 迁移辅助（truncate；查表结构） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

async function main() {
  const qi = (db as any).getQueryInterface()
  const action = process.argv[2] || 'status'
  if (action === 'truncate') {
    await qi.dropTable('share_item_map').catch(() => console.log('share_item_map 不存在，跳过 drop'))
    await qi.dropTable('share_item').catch(() => console.log('share_item 不存在'))
    console.log('已 drop share_item / share_item_map（重启后端由 sync 按新 schema 重建）')
  } else {
    const tables = await qi.showAllTables()
    const hit = (tables as string[]).filter((t) => String(t).includes('share_item'))
    let itemCount = null
    try { itemCount = await (db as any).models.ShareItem.count() } catch { itemCount = 'ERR' }
    console.log(JSON.stringify({ itemTables: hit, itemCount }, null, 1))
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
