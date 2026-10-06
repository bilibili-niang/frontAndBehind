import { createRequire } from 'node:module'
import path from 'node:path'
import { inspect } from 'node:util'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()
;(db as any).options.logging = (sql: string) => {
  if (sql.includes('FROM `share`') && sql.includes('LIMIT')) console.log('REAL SQL:', sql.replace(/Executing \(default\): /, '').slice(-320))
}
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository() as any
const whereObj = repo.buildNoFidWhere('QUARK')
console.log('where 对象（含 Symbol 键）:', inspect(whereObj, { showHidden: false, depth: 4, symbols: true }).slice(0, 400))
const rows = (await repo.findNoFidRows('QUARK', 3)) as any[]
console.log('选出行数:', rows.length)
for (const r of rows) {
  const p = r.get({ plain: true }) as any
  console.log(' -', p.title?.slice(0, 22), '| 树含fid:', JSON.stringify(p.fileTree ?? {}).includes('"fid"'))
}
await db.close()
process.exit(0)
