import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository()
const rows = (await repo.findNoFidRows('QUARK', 5)) as any[]
console.log('选批条数:', rows.length)
for (const r of rows.slice(0, 5)) {
  const p = r.get({ plain: true }) as any
  console.log(' -', p.title?.slice(0, 22), '| 树含fid:', JSON.stringify(p.fileTree ?? {}).includes('"fid"'))
}
await db.close()
process.exit(0)
