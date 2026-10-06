import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()

const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository()
const rows = (await repo.findNoFidRows('QUARK', 8)) as any[]
console.log('findNoFidRows 选批（前8条）:')
for (const r of rows) {
  const plain = r.get({ plain: true }) as any
  const text = JSON.stringify(plain.fileTree ?? {})
  console.log(' ', plain.title?.slice(0, 22), '| 树文本含 "fid":', text.includes('"fid"'), '| 树长度:', text.length)
}
await db.close()
process.exit(0)
