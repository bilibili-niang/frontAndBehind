import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = req('sequelize')
const Share = (db as any).models.Share
const rows = await Share.findAll({ where: { aiReviewStatus: { [Op.ne]: null } }, order: [['aiReviewedAt', 'DESC']], limit: 2, attributes: ['id', 'title', 'aiReviewStatus', 'aiReviewResult'], raw: true })
for (const r of rows) console.log(r.id.slice(0, 8), r.aiReviewStatus, JSON.stringify(r.aiReviewResult).slice(0, 420), '\n')
const maps = await (db as any).models.ShareItemMap.count()
console.log('share_item_map 总边数:', maps)
await (db as any).close()
