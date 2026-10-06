import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()
// 运行时改全局 logging 抓 repo 方法的真实 SQL
;(db as any).options.logging = (sql: string) => {
  if (sql.includes('SELECT')) console.log('REAL SQL:', sql.replace(/Executing \(default\): /, '').slice(0, 520))
}
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const repo = new ShareRepository()
const rows = (await repo.findNoFidRows('QUARK', 2)) as any[]
console.log('选出:', rows.length, '条')
await db.close()
process.exit(0)
