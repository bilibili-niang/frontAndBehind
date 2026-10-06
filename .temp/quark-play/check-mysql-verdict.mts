import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository()
const rows = (await repo.findNoFidRows('QUARK', 3)) as any[]
const ids = rows.map((r) => r.get({ plain: true }).id)
console.log('选出行 ids:', ids.join(','))
const [check] = await db.query(
  "SELECT id, title, fileTree LIKE :pat AS likeHit FROM share WHERE id IN (:ids)",
  { replacements: { pat: '%"fid"%', ids } },
)
for (const c of check as any[]) console.log(' ', c.title?.slice(0, 22), '| MySQL LIKE命中(1=有fid):', c.likeHit)
await db.close()
process.exit(0)
