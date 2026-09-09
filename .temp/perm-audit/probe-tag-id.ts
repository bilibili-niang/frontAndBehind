import { createRequire } from 'node:module'
import path from 'node:path'
async function main() {
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { ShareTag } = await import('@/schema/share/ShareTag')
const tag = await ShareTag.findOne({ where: { name: '网盘资源' } as any })
if (!tag) { console.log('未找到'); return }
console.log('tag.id =', tag.id)
console.log('dataValues.id =', tag.dataValues?.id)
console.log('keys:', Object.keys(tag.get({ plain: true })))
process.exit(0)
}
main()
