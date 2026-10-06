import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()

const { Op } = requireFromApp('sequelize')
const Share = db.models.Share
const n = await Share.count({
  where: {
    linkStatus: { [Op.in]: [1, 0] },
    platform: 'QUARK',
    fileTree: { [Op.notLike]: '%"fid"%' },
  },
  logging: (sql: string) => {
    if (sql.includes('COUNT')) console.log('SEQ SQL:', sql.replace(/Executing \(default\): /, '').slice(0, 420))
  },
})
console.log('Sequelize 口径 COUNT:', n)

// 样例：Sequelize 口径下计入的行（裸 SQL 不计入的）
const rows = await Share.findAll({
  where: {
    linkStatus: { [Op.in]: [1, 0] },
    platform: 'QUARK',
    fileTree: { [Op.notLike]: '%"fid"%' },
  },
  limit: 3,
  attributes: ['id', 'title'],
  logging: false,
})
for (const r of rows) {
  const ft = r.get({ plain: true } as any) as any
  const head = JSON.stringify(ft.fileTree ?? {}).slice(0, 100)
  const hasFid = JSON.stringify(ft.fileTree ?? {}).includes('"fid"')
  console.log(' 样例:', ft.title?.slice(0, 20), '| 文本含 "fid":', hasFid, '|', head)
}
await db.close()
process.exit(0)
