import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const Sequelize = require('sequelize')
const dotenv = require('dotenv')
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })
const seq = new Sequelize(process.env.DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306), dialect: 'mysql', logging: false,
})
const [rows] = await seq.query(`SELECT id, url, title, JSON_EXTRACT(fileTree, '$.tree') AS root FROM share WHERE platform='QUARK' AND deletedAt IS NULL AND JSON_EXTRACT(fileTree, '$.tree') IS NOT NULL ORDER BY updatedAt DESC LIMIT 5`)
for (const r of rows) {
  console.log(r.id, '|', r.title?.slice(0, 20), '|', r.url?.slice(0, 55))
  const root = typeof r.root === 'string' ? JSON.parse(r.root) : r.root
  const find = (n) => {
    if (!n) return null
    if (n.type === 'file' && n.fid && /\.(mkv|mp4|avi|rmvb)$/i.test(n.name || '')) return n
    for (const c of n.children || []) { const hit = find(c); if (hit) return hit }
    return null
  }
  const v = find(root)
  console.log('   视频:', v ? `${v.name} fid=${v.fid}` : '(树里没有带 fid 的视频)')
}
await seq.close()
