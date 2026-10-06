import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()

const Share = db.models.Share
const { Op, literal } = requireFromApp('sequelize')
const where = {
  linkStatus: { [Op.in]: [1, 0] },
  platform: 'QUARK',
  [Op.and]: [literal('fileTree IS NOT NULL AND fileTree NOT LIKE \'%"fid"%\'')],
}
const rows = await Share.findAll({
  where,
  order: [['updatedAt', 'DESC']],
  limit: 5,
  attributes: ['id', 'title', 'fileTree'],
  logging: (sql: string) => console.log('FINAL SQL:', sql.replace(/Executing \(default\): /, '').slice(0, 600)),
})
console.log('返回行数:', rows.length)
for (const r of rows) {
  const p = r.get({ plain: true }) as any
  console.log(' -', p.title?.slice(0, 22), '| 树含fid:', JSON.stringify(p.fileTree ?? {}).includes('"fid"'))
}
await db.close()
process.exit(0)
