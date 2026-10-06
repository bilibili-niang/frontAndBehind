import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()
;(db as any).options.logging = (sql: string) => {
  if (sql.includes('FROM `share`') && sql.includes('LIMIT')) console.log('REAL SQL 尾部:', sql.replace(/Executing \(default\): /, '').slice(-220))
}
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository() as any
const rows = (await repo.findNoFidRows('QUARK', 5)) as any[]
console.log('选出行数:', rows.length)
for (const r of rows) {
  const p = r.get({ plain: true }) as any
  console.log(' -', p.title?.slice(0, 24), '| 树含fid:', JSON.stringify(p.fileTree ?? {}).includes('"fid"'))
}
const count = await repo.countNoFidRows('QUARK')
console.log('countNoFidRows:', count)
await db.close()
process.exit(0)
